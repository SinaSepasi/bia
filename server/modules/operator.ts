/** کارهای اپراتور. هر کار و هر دیدن گفت‌وگو یک ردیف در operator_log دارد، بدون نام و متن خصوصی. */
import { all, get, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { emit } from '../core/events.ts';
import { Fail, type Route } from '../core/http.ts';
import { companionIds, mini, newsTitle, planCard, planRow, titleOf, type PlanRow } from '../core/access.ts';
import { cancelPlan, closeRequest, leavePlan, sweep, systemMessage } from '../core/lifecycle.ts';
import type { MessageView, OpQueue, OpStats, ThreadKind, ThreadView } from '../../shared/contract.ts';
import { makeCode } from './auth.ts';
import { announceInvites } from './invitations.ts';
import { removeMedia } from './media.ts';
import { setPhoto } from './me.ts';

const log = (op: string, action: string, target: string | null, note: string | null = null) =>
  run('INSERT INTO operator_log(operator_id,action,target_id,note,created_at) VALUES(?,?,?,?,?)', op, action, target, note, now());
const bad = (why: string): never => { throw new Fail('bad_input', { why }, 400); };
const AHEAD = 'p.cancelled_at IS NULL AND p.ended_at IS NULL AND p.starts_at>?';

function voidCode(id: string) {
  run('UPDATE invite_codes SET void_at=? WHERE id=? AND void_at IS NULL', now(), id);
  run('DELETE FROM sessions WHERE code_id=?', id);
}
/** برنامه‌های پیش رو لغو، همراهی‌ها و درخواست‌ها و دعوت‌ها بسته، کد و ورودها باطل */
function closeAccount(id: string) {
  sweep();
  for (const p of all<{ id: string }>(`SELECT p.id FROM plans p WHERE p.host_id=? AND ${AHEAD}`, id, now())) cancelPlan(p.id, 'operator');
  for (const r of all<{ id: string; plan_id: string; status: string }>(`SELECT r.id,r.plan_id,r.status FROM requests r JOIN plans p ON p.id=r.plan_id WHERE r.user_id=? AND r.status IN('pending','accepted') AND ${AHEAD}`, id, now()))
    if (r.status === 'accepted') leavePlan(r.plan_id, id, 'closed'); else closeRequest(r.id, 'closed');
  run("UPDATE invitations SET status='closed',decided_at=? WHERE status='pending' AND (from_id=? OR to_id=?)", now(), id, id);
  run('UPDATE companions SET a_yes_at=NULL,b_yes_at=NULL WHERE user_a=? OR user_b=?', id, id);
  for (const c of all<{ id: string }>('SELECT id FROM invite_codes WHERE user_id=? AND void_at IS NULL', id)) voidCode(c.id);
  run('DELETE FROM sessions WHERE user_id=?', id);
  run('UPDATE users SET closed_at=coalesce(closed_at,?) WHERE id=?', now(), id);
}
function eraseUser(id: string, op: string) {
  closeAccount(id); setPhoto(id, null, op);
  for (const m of all<{ id: string }>('SELECT id FROM media WHERE owner_id=? AND removed_at IS NULL', id)) removeMedia(m.id, op);
  run(`UPDATE users SET first_name='کاربر حذف‌شده',birth_year=NULL,gender=NULL,job=NULL,neighborhood=NULL,levels='{}',free_days='[]',places='[]',
    answers='[null,null,null]',interests='[]',erased_at=? WHERE id=?`, now(), id);
  run('UPDATE invite_codes SET issued_to=NULL WHERE user_id=?', id);
  /* نام این فرد در عنوان خبرهای همراهیِ دیگران */
  run("UPDATE events SET title=NULL WHERE type IN('companion_request','companion_accepted') AND ref_id IN(SELECT id FROM companions WHERE user_a=? OR user_b=?)", id, id);
}
const target = (id: string, me: string) => {
  const u = get<{ id: string; gender: string | null; closed_at: number | null; erased_at: number | null }>('SELECT id,gender,closed_at,erased_at FROM users WHERE id=?', id);
  if (!u) throw new Fail('not_found'); if (id === me) throw new Fail('forbidden');
  return u;
};
const openReport = (id: string) => {
  const r = get<{ id: string; reporter_id: string; about_id: string; plan_id: string | null; reason: string }>("SELECT * FROM reports WHERE id=? AND status='open'", id);
  if (!r) throw new Fail('not_found'); return r;
};
const settle = (r: { id: string; reporter_id: string }, status: 'handled' | 'dismissed') => {
  run('UPDATE reports SET status=?,resolved_at=? WHERE id=?', status, now(), r.id);
  emit(r.reporter_id, 'report_result', { ref: r.id });
};
const waiting = (id: string): PlanRow => {
  const p = planRow(id); if (!p) throw new Fail('not_found');
  if (p.review !== 'waiting') throw new Fail('not_pending');
  if (p.cancelled_at || p.ended_at || p.starts_at <= now()) throw new Fail('closed');
  return p;
};

function thread(kind: ThreadKind, id: string, title: string, plan: string | null): ThreadView {
  const col = { plan: 'plan_id', request: 'request_id', companion: 'companion_id' }[kind];
  const messages = all<{ id: number; author_id: string | null; body: string; client_id: string | null; created_at: number }>(`SELECT id,author_id,body,client_id,created_at FROM messages WHERE ${col}=? ORDER BY id`, id)
    .map((m): MessageView => ({ id: m.id, author: m.author_id ? mini(m.author_id) : null, mine: false, body: m.body, client_id: null, at: m.created_at }));
  return { kind, id, title, subtitle: '', can_write: false, closed_reason: null, left_messages: null, plan_id: plan, other: null, messages };
}

export const routes: Route[] = [
  { method: 'GET', path: '/op/queue', auth: 'op', run({ me }): OpQueue {
    return {
      events: all<PlanRow>(`SELECT p.* FROM plans p WHERE p.review='waiting' AND ${AHEAD} ORDER BY p.review_due_at`, now()).map((p) => ({
        plan: planCard(p, me), host_name: mini(p.host_id).name, wanted: p.wanted_capacity ?? p.capacity, due_at: p.review_due_at ?? p.starts_at, meet_text: p.meet_text, starts_at: p.starts_at })),
      reports: all("SELECT r.*,(SELECT count(DISTINCT reporter_id) FROM reports x WHERE x.about_id=r.about_id AND x.status='open') n FROM reports r WHERE status='open' ORDER BY due_at").map((r) => ({
        id: r.id, reason: r.reason, body: r.body, about: mini(r.about_id), reporter: mini(r.reporter_id), plan_id: r.plan_id, at: r.created_at, due_at: r.due_at, reporters_count: r.n })),
      codes: all('SELECT id,issued_to,user_id,created_at,void_at FROM invite_codes ORDER BY created_at DESC,rowid DESC').map((c) => ({ id: c.id, issued_to: c.issued_to, user: c.user_id ? mini(c.user_id) : null, created_at: c.created_at, void_at: c.void_at })),
      users: all('SELECT id,first_name,gender,closed_at,erased_at FROM users ORDER BY created_at DESC').map((u) => ({ id: u.id, name: u.first_name, gender: u.gender, closed: !!u.closed_at, erased: !!u.erased_at })),
    };
  } },
  /* user_id یعنی کد جایگزین برای همان حساب: کد قبلی باطل می‌شود و کد تازه به همان حساب وارد می‌شود */
  { method: 'POST', path: '/op/codes', auth: 'op', run({ body, me }) {
    const to = String(body.issued_to ?? '').trim() || null, user = body.user_id ?? null; if (to && to.length > 60) bad('issued_to');
    return tx(() => {
      if (user) {
        const u = get<{ closed_at: number | null }>('SELECT closed_at FROM users WHERE id=?', user); if (!u || u.closed_at) throw new Fail('not_found');
        for (const c of all<{ id: string }>('SELECT id FROM invite_codes WHERE user_id=? AND void_at IS NULL', user)) voidCode(c.id);
      }
      const c = makeCode(to, user); log(me.id, 'code_new', c.id); return c;
    });
  } },
  { method: 'POST', path: '/op/codes/:id/void', auth: 'op', run({ params, me }) {
    tx(() => { if (!get('SELECT 1 FROM invite_codes WHERE id=?', params.id)) throw new Fail('not_found'); voidCode(params.id); log(me.id, 'code_void', params.id); });
  } },
  { method: 'POST', path: '/op/plans/:id/approve', auth: 'op', run({ params, me }) {
    tx(() => {
      sweep(); const p = waiting(params.id), cap = p.wanted_capacity ?? p.capacity;
      run('UPDATE plans SET capacity=?,approved_capacity=max(approved_capacity,?),wanted_capacity=NULL,review=NULL,review_note=NULL,review_due_at=NULL,published_at=coalesce(published_at,?) WHERE id=?', cap, cap, now(), p.id);
      log(me.id, 'plan_approve', p.id); emit(p.host_id, 'event_approved', { plan: p.id, title: newsTitle(p) });
      if (!p.published_at) return announceInvites(p.id);
      systemMessage(p.id, `ظرفیت برنامه ${cap.toLocaleString('fa-IR')} همراه شد.`);
      for (const u of companionIds(p.id)) emit(u, 'plan_changed', { plan: p.id, title: newsTitle(p) });
    });
  } },
  { method: 'POST', path: '/op/plans/:id/return', auth: 'op', run({ params, body, me }) {
    const note = String(body.note ?? '').trim(); if (note.length < 3 || note.length > 300) bad('note');
    tx(() => {
      const p = waiting(params.id);
      run("UPDATE plans SET review='returned',review_note=?,review_due_at=NULL WHERE id=?", note, p.id);
      log(me.id, 'plan_return', p.id, note); emit(p.host_id, 'event_returned', { plan: p.id, title: newsTitle(p) });
    });
  } },
  /* فقط گفت‌وگوهای مربوط به گزارش باز: دونفرهٔ دو طرف، و گروه همان برنامهٔ گزارش */
  { method: 'GET', path: '/op/reports/:id/thread', auth: 'op', run({ params, me }) {
    return tx(() => {
      const r = openReport(params.id), items: ThreadView[] = [], a = r.reporter_id, b = r.about_id;
      for (const q of all<{ id: string; plan_id: string }>('SELECT r.id,r.plan_id FROM requests r JOIN plans p ON p.id=r.plan_id WHERE (p.host_id=? AND r.user_id=?) OR (p.host_id=? AND r.user_id=?) ORDER BY r.created_at DESC', a, b, b, a))
        if (!r.plan_id || q.plan_id === r.plan_id) items.push(thread('request', q.id, 'گفت‌وگوی درخواست، ' + titleOf(planRow(q.plan_id)!), q.plan_id));
      const c = get<{ id: string }>('SELECT id FROM companions WHERE user_a=min(?,?) AND user_b=max(?,?)', a, b, a, b); if (c) items.push(thread('companion', c.id, 'گفت‌وگوی دو همراه', null));
      if (r.plan_id) items.push(thread('plan', r.plan_id, 'گفت‌وگوی گروه، ' + titleOf(planRow(r.plan_id)!), r.plan_id));
      log(me.id, 'report_thread', r.id);
      return { items: items.filter((x) => x.messages.length) };
    });
  } },
  { method: 'POST', path: '/op/reports/:id/resolve', auth: 'op', run({ params, body, me }) {
    const act = body.action; if (!['dismiss', 'notice', 'close'].includes(act)) bad('action');
    tx(() => {
      const r = openReport(params.id);
      /* پروفایل جعلی تأییدشده خطای سنگین است؛ یا رد می‌شود یا حساب بسته می‌شود */
      if (act === 'notice' && r.reason === 'fake') bad('fake_is_severe');
      if (act === 'close') {
        if (r.about_id === me.id) throw new Fail('forbidden');
        closeAccount(r.about_id);
        for (const x of all("SELECT id,reporter_id FROM reports WHERE about_id=? AND status='open'", r.about_id)) settle(x, 'handled');
      } else { settle(r, act === 'dismiss' ? 'dismissed' : 'handled'); if (act === 'notice') emit(r.about_id, 'operator_notice'); }
      log(me.id, 'report_' + act, r.id);
    });
  } },
  /* dry:true فقط فهرست برنامه‌هایی را می‌دهد که بسته می‌شوند */
  { method: 'PATCH', path: '/op/users/:id/gender', auth: 'op', run({ params, body, me }) {
    const g = body.gender; if (g !== 'f' && g !== 'm') bad('gender');
    return tx(() => {
      const u = get<{ gender: string | null; erased_at: number | null }>('SELECT gender,erased_at FROM users WHERE id=?', params.id); if (!u || u.erased_at) throw new Fail('not_found');
      sweep();
      const hosted = g === 'm' ? all<PlanRow>(`SELECT p.* FROM plans p WHERE p.host_id=? AND p.women_only=1 AND ${AHEAD}`, params.id, now()) : [];
      const reqs = g === 'm' ? all<{ id: string; plan_id: string; status: string }>(`SELECT r.id,r.plan_id,r.status FROM requests r JOIN plans p ON p.id=r.plan_id WHERE r.user_id=? AND p.women_only=1 AND r.status IN('pending','accepted') AND ${AHEAD}`, params.id, now()) : [];
      const affected = [...hosted, ...reqs.map((r) => planRow(r.plan_id)!)].map((p) => ({ id: p.id, title: titleOf(p), starts_at: p.starts_at }));
      if (body.dry === true) return { affected };
      for (const p of hosted) cancelPlan(p.id, 'operator');
      for (const r of reqs) if (r.status === 'accepted') { leavePlan(r.plan_id, params.id, 'closed'); emit(params.id, 'membership_closed', { plan: r.plan_id, title: newsTitle(planRow(r.plan_id)!) }); } else closeRequest(r.id, 'closed');
      if (g === 'm') run("UPDATE invitations SET status='closed',decided_at=? WHERE to_id=? AND status='pending' AND plan_id IN(SELECT id FROM plans WHERE women_only=1)", now(), params.id);
      run('UPDATE users SET gender=? WHERE id=?', g, params.id); log(me.id, 'user_gender', params.id, `${u.gender}>${g}`);
      return { affected };
    });
  } },
  { method: 'POST', path: '/op/users/:id/close', auth: 'op', run({ params, me }) {
    tx(() => { target(params.id, me.id); closeAccount(params.id); log(me.id, 'user_close', params.id); });
  } },
  { method: 'POST', path: '/op/users/:id/erase', auth: 'op', run({ params, me }) {
    tx(() => { if (target(params.id, me.id).erased_at) return; eraseUser(params.id, me.id); log(me.id, 'user_erase', params.id); });
  } },
  { method: 'GET', path: '/op/stats', auth: 'op', run(): OpStats {
    const n = (sql: string) => get<{ n: number }>(sql)!.n;
    return { users: n('SELECT count(*) n FROM users WHERE closed_at IS NULL'), plans: n('SELECT count(*) n FROM plans'), requests: n('SELECT count(*) n FROM requests'),
      accepted: n("SELECT count(*) n FROM requests WHERE status IN('accepted','left','removed')"),
      hit_request_cap: n("SELECT count(DISTINCT user_id) n FROM cap_hits WHERE cap='requests'"), hit_message_cap: n("SELECT count(DISTINCT user_id) n FROM cap_hits WHERE cap='messages'") };
  } },
];
