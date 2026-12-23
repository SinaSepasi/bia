import { Fail, type Ctx, type Route, type UserRow } from '../core/http.ts';
import { all, get, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { emit } from '../core/events.ts';
import { blocked, chatOpen, isMember, memberIds, mini, titleOf, visiblePlan, type PlanRow } from '../core/access.ts';
import { sweep } from '../core/lifecycle.ts';
import { DAY, MESSAGES_BEFORE, telIn } from '../../shared/rules.ts';
import { fa } from '../../shared/format.ts';
import type { MessageView, PersonMini, ThreadKind, ThreadRow, ThreadView } from '../../shared/contract.ts';

interface Msg { id: number; author_id: string | null; body: string; client_id: string | null; created_at: number; plan_id: string | null; request_id: string | null; companion_id: string | null }
interface Thread { kind: ThreadKind; id: string; title: string; subtitle: string; can_write: boolean; closed_reason: ThreadView['closed_reason']; left: number | null; plan_id: string | null; other: PersonMini | null; people: string[]; since: number }
const COL = { plan: 'plan_id', request: 'request_id', companion: 'companion_id' } as const;
const HISTORY = 500;

function planThread(id: string, me: UserRow): Thread {
  const p = visiblePlan(id, me);
  if (!p || !isMember(id, me.id)) throw new Fail('not_found');
  if (!chatOpen(p)) throw new Fail('closed');
  const people = memberIds(id);
  return { kind: 'plan', id, title: titleOf(p), subtitle: `گفت‌وگوی گروه، ${fa(people.length)} نفر`, can_write: true, closed_reason: null, left: null, plan_id: id, other: null, people,
    since: get('SELECT decided_at t FROM requests WHERE plan_id=? AND user_id=? AND status=?', id, me.id, 'accepted')?.t ?? p.created_at };
}
function requestThread(id: string, me: UserRow): Thread {
  const r = get<{ plan_id: string; user_id: string; host_id: string; status: string; expires_at: number; created_at: number }>(
    'SELECT r.plan_id,r.user_id,r.status,r.expires_at,r.created_at,p.host_id FROM requests r JOIN plans p ON p.id=r.plan_id WHERE r.id=?', id);
  if (!r || (me.id !== r.user_id && me.id !== r.host_id)) throw new Fail('not_found');
  const oid = me.id === r.user_id ? r.host_id : r.user_id;
  if (blocked(me.id, oid)) throw new Fail('not_found');
  const pending = r.status === 'pending' && r.expires_at > now();
  const left = pending ? Math.max(0, MESSAGES_BEFORE - get<{ n: number }>('SELECT count(*) n FROM messages WHERE request_id=? AND author_id=?', id, me.id)!.n) : null;
  const other = mini(oid, me);
  const p = get<PlanRow>('SELECT * FROM plans WHERE id=?', r.plan_id)!;
  return { kind: 'request', id, title: other.name, subtitle: titleOf(p), can_write: pending && left! > 0,
    closed_reason: pending ? (left ? null : 'cap') : r.status === 'expired' || r.status === 'pending' ? 'expired' : 'pending_over',
    left, plan_id: r.plan_id, other, people: [r.user_id, r.host_id], since: r.created_at };
}
function companionThread(id: string, me: UserRow): Thread {
  const c = get<{ user_a: string; user_b: string; at: number }>(
    'SELECT user_a,user_b,max(a_yes_at,b_yes_at) at FROM companions WHERE id=? AND a_yes_at IS NOT NULL AND b_yes_at IS NOT NULL AND a_no_at IS NULL AND b_no_at IS NULL', id);
  if (!c || (me.id !== c.user_a && me.id !== c.user_b)) throw new Fail('not_found');
  const oid = me.id === c.user_a ? c.user_b : c.user_a;
  if (blocked(me.id, oid)) throw new Fail('not_found');
  const other = mini(oid, me);
  return { kind: 'companion', id, title: other.name, subtitle: 'همراه شما', can_write: true, closed_reason: null, left: null, plan_id: null, other, people: [c.user_a, c.user_b], since: c.at };
}
const open = (kind: ThreadKind, id: string, me: UserRow) => (kind === 'plan' ? planThread : kind === 'request' ? requestThread : companionThread)(id, me);

/** نام نویسنده‌ها، هر کدام یک بار؛ mini طرف مسدودی را «یک همراه» می‌کند */
function writer(me: UserRow) {
  const seen = new Map<string, PersonMini>();
  return (id: string): PersonMini => {
    let m = seen.get(id);
    if (!m) seen.set(id, (m = mini(id, me)));
    return m;
  };
}
const view = (m: Msg, me: UserRow, who = writer(me)): MessageView => ({ id: m.id, author: m.author_id ? who(m.author_id) : null, mine: m.author_id === me.id, body: m.body, client_id: m.author_id === me.id ? m.client_id : null, at: m.created_at });

function read(kind: ThreadKind, c: Ctx): ThreadView {
  const t = open(kind, c.params.id, c.me), who = writer(c.me);
  const rows = all<Msg>(`SELECT * FROM messages WHERE ${COL[kind]}=? ORDER BY id DESC LIMIT ${HISTORY}`, t.id).reverse();
  return { kind, id: t.id, title: t.title, subtitle: t.subtitle, can_write: t.can_write, closed_reason: t.closed_reason, left_messages: t.left, plan_id: t.plan_id, other: t.other, messages: rows.map((m) => view(m, c.me, who)) };
}
function write(kind: ThreadKind, c: Ctx): MessageView {
  const body = typeof c.body?.body === 'string' ? c.body.body.trim() : '', client = c.body?.client_id;
  if (!body || body.length > 400 || typeof client !== 'string' || !client || client.length > 64) throw new Fail('bad_input');
  tx(() => sweep());
  const t = open(kind, c.params.id, c.me);
  /* فرستادن دوباره حتی بعد از بسته شدن گفت‌وگو همان پیام ثبت‌شده را برمی‌گرداند */
  const old = get<Msg>('SELECT * FROM messages WHERE author_id=? AND client_id=?', c.me.id, client);
  if (old) { if (old[COL[kind]] !== t.id) throw new Fail('bad_input'); return view(old, c.me); }
  if (kind === 'request') {
    if (t.left === null) throw new Fail('read_only');
    if (!t.left) { tx(() => run("INSERT INTO cap_hits(user_id,cap,created_at) VALUES(?,'messages',?)", c.me.id, now())); throw new Fail('message_cap'); }
    if (telIn(body)) throw new Fail('phone_in_text');
  }
  return tx(() => {
    const id = Number(run(`INSERT INTO messages(${COL[kind]},author_id,body,client_id,created_at) VALUES(?,?,?,?,?)`, t.id, c.me.id, body, client, now()).lastInsertRowid);
    for (const u of t.people) if (u !== c.me.id) emit(u, 'message', { plan: t.plan_id, ref: `${kind}:${t.id}` });
    return view(get<Msg>('SELECT * FROM messages WHERE id=?', id)!, c.me);
  });
}

function threads(me: UserRow): ThreadRow[] {
  const recent = now() - 30 * DAY;
  const keys: [ThreadKind, string][] = [
    ...all('SELECT plan_id id FROM members WHERE user_id=?', me.id).map((r): [ThreadKind, string] => ['plan', r.id]),
    ...all("SELECT r.id FROM requests r JOIN plans p ON p.id=r.plan_id WHERE (r.user_id=? OR p.host_id=?) AND (r.status='pending' OR r.decided_at>?)", me.id, me.id, recent).map((r): [ThreadKind, string] => ['request', r.id]),
    ...all('SELECT id FROM companions WHERE user_a=? OR user_b=?', me.id, me.id).map((r): [ThreadKind, string] => ['companion', r.id]),
  ];
  const out: ThreadRow[] = [];
  for (const [kind, id] of keys) {
    let t: Thread;
    try { t = open(kind, id, me); } catch (e) { if (e instanceof Fail) continue; throw e; }
    const last = get<Msg>(`SELECT * FROM messages WHERE ${COL[kind]}=? ORDER BY id DESC LIMIT 1`, id);
    /* گفت‌وگوی خالی: گروه تک‌نفره و درخواست بی‌متن در فهرست نمی‌آید */
    if (!last && (kind === 'request' || t.people.length < 2)) continue;
    const unread = get<{ n: number }>(`SELECT count(*) n FROM messages WHERE ${COL[kind]}=? AND author_id IS NOT ? AND id>coalesce((SELECT last_id FROM thread_seen WHERE user_id=? AND thread=?),0)`, id, me.id, me.id, `${kind}:${id}`)!.n;
    out.push({ kind, id, title: t.title, plan_title: kind === 'request' ? t.subtitle : null, last: last?.body ?? '', at: last?.created_at ?? t.since, unread, other: t.other });
  }
  return out.sort((a, b) => b.at - a.at);
}
function seen(c: Ctx) {
  const { kind, id, last_id } = c.body ?? {};
  if (!Object.hasOwn(COL, String(kind)) || typeof id !== 'string' || !Number.isSafeInteger(last_id) || last_id < 0) throw new Fail('bad_input');
  open(kind, id, c.me);
  tx(() => run(`INSERT INTO thread_seen(user_id,thread,last_id) VALUES(?,?,min(?,coalesce((SELECT max(id) FROM messages WHERE ${COL[kind as ThreadKind]}=?),0)))
    ON CONFLICT(user_id,thread) DO UPDATE SET last_id=max(last_id,excluded.last_id)`, c.me.id, `${kind}:${id}`, last_id, id));
}
export const routes: Route[] = [
  ...(['plan', 'request', 'companion'] as const).flatMap((kind): Route[] => [
    { method: 'GET', path: `/${kind}s/:id/messages`, auth: 'user', run: (c) => read(kind, c) },
    { method: 'POST', path: `/${kind}s/:id/messages`, auth: 'user', run: (c) => write(kind, c) },
  ]),
  { method: 'GET', path: '/me/threads', auth: 'user', run: (c) => ({ items: threads(c.me) }) },
  { method: 'POST', path: '/threads/seen', auth: 'user', run: seen },
];
