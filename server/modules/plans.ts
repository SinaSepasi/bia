/** برنامه: نقشه، ثبت، ویرایش، عکس مسیر، لغو، پایان و برنامه‌های من (بخش ۴.۲) */
import type { CancelReason, InvitationView, MyPlans, PlanView } from '../../shared/contract.ts';
import { DAY, EVENT_LEAD_HOURS, EVENT_MAX, HEADLAMP, HOUR, LEVEL, MAX_DAYS, PLAN_MAX, dayOf, inDark, lvMin, risky, telIn } from '../../shared/rules.ts';
import { dayText, fa, hm, joint, toman } from '../../shared/format.ts';
import { placeOf } from '../../shared/places.ts';
import { cannotRequest, companionIds, invitationView, levelOf, newsTitle, openPlans, planCard, planRow, planView, visiblePlan, type PlanRow } from '../core/access.ts';
import { now } from '../core/clock.ts';
import { all, get, newId, run, tx } from '../core/db.ts';
import { emit } from '../core/events.ts';
import { Fail, type Route, type UserRow } from '../core/http.ts';
import { cancelPlan, chooseTime, closeIfFull, endPlan, leavePlan, sweep, systemMessage, timeChanged, withOverlap } from '../core/lifecycle.ts';
import { announceInvites, invite } from './invitations.ts';

const bad = (field: string, why?: string) => new Fail('bad_input', why ? { field, why } : { field }, 400);
export const viewOf = (id: string, me: UserRow): PlanView => planView(planRow(id)!, me);
/** برنامهٔ خودم؛ برای دیگران «پیدا نشد» */
export const hosted = (id: string, me: UserRow): PlanRow => { const p = planRow(id); if (!p || p.host_id !== me.id) throw new Fail('not_found'); return p; };
/** هر نوشتن: اول جاروی مهلت‌ها در تراکنش خودش (تا خطای بعدی آن را برنگرداند)، بعد خود کار */
export const write = <T>(fn: () => T): T => { sweep(); return tx(fn); };

/* ---------- سنجیدن ورودی ---------- */
const int = (v: unknown, field: string, min: number, max: number): number => { if (!Number.isInteger(v) || (v as number) < min || (v as number) > max) throw bad(field); return v as number; };
const str = (v: unknown, field: string, min: number, max: number): string => { const s = typeof v === 'string' ? v.trim() : null; if (s === null || s.length < min || s.length > max) throw bad(field); return s; };
const flag = (v: unknown, field: string): number => { if (v == null) return 0; if (typeof v !== 'boolean') throw bad(field); return +v; };
const needsOf = (v: unknown): string[] => {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > 20) throw bad('needs');
  const l = [...new Set(v.map((x) => str(x, 'needs', 1, 60)))]; if (l.some(telIn)) throw new Fail('phone_in_text', { field: 'needs' });
  return l;
};
const noteOf = (v: unknown) => { const s = v == null ? '' : str(v, 'note', 0, 300); if (telIn(s)) throw new Fail('phone_in_text', { field: 'note' }); return s; };
const measure = (activity: PlanRow['activity'], b: any): Pick<PlanRow, 'ascent_m' | 'distance_km'> => {
  const km = b.distance_km ?? null, up = b.ascent_m ?? null;
  if (up !== null || activity === 'hike') int(up, 'ascent_m', 0, 5000);
  if ((km !== null || activity !== 'hike') && (typeof km !== 'number' || !(km > 0 && km <= 100))) throw bad('distance_km');
  return { ascent_m: up, distance_km: km };
};
type Shape = Pick<PlanRow, 'activity' | 'starts_at' | 'ends_at' | 'level' | 'ascent_m' | 'distance_km'>;
const checkTime = (s: Shape, n: number) => {
  if (s.starts_at <= n) throw bad('starts_at', 'past');
  if (dayOf(s.starts_at) > dayOf(n + (MAX_DAYS - 1) * DAY)) throw bad('starts_at', 'too_far');
  if (s.ends_at <= s.starts_at) throw bad('ends_at', 'before_start');
  if (dayOf(s.ends_at) !== dayOf(s.starts_at)) throw bad('ends_at', 'other_day');
};
const checkLevel = (s: Shape, me: UserRow) => {
  const min = lvMin(s.activity, (s.ends_at - s.starts_at) / HOUR, s.ascent_m, s.distance_km), mine = levelOf(me, s.activity);
  if (s.level < min) throw new Fail('level_too_low', { min_level: min });
  if (!mine) throw new Fail('profile_incomplete', { missing: ['level'] });
  if (mine < s.level) throw new Fail('below_host_level', { host_level: mine });
};
const checkLead = (starts: number, n: number) => { if (starts - n < EVENT_LEAD_HOURS * HOUR) throw new Fail('event_too_soon', { hours: EVENT_LEAD_HOURS }); };
const tellCompanions = (p: PlanRow) => { for (const u of companionIds(p.id)) emit(u, 'plan_changed', { plan: p.id, title: newsTitle(p) }); };

/* ---------- ثبت ---------- */
function create(b: any, me: UserRow): string {
  const n = now(), id = newId(), activity = b.activity as PlanRow['activity'];
  if (!['hike', 'walk', 'run'].includes(activity)) throw bad('activity');
  if (typeof b.place_id !== 'string' || !placeOf(b.place_id)) throw bad('place_id');
  const s: Shape = { activity, starts_at: int(b.starts_at, 'starts_at', 0, 1e11), ends_at: int(b.ends_at, 'ends_at', 0, 1e11), level: int(b.level, 'level', 1, 3) as 1 | 2 | 3, ...measure(activity, b) };
  const meet = str(b.meet_text, 'meet_text', 3, 120), cap = int(b.capacity, 'capacity', 1, EVENT_MAX), event = cap > PLAN_MAX;
  const cost = int(b.shared_cost ?? 0, 'shared_cost', 0, 20000), needs = needsOf(b.needs), note = noteOf(b.note), women = flag(b.women_only, 'women_only'), auto = flag(b.auto_accept, 'auto_accept');
  const invites = b.invite_ids ?? []; if (!Array.isArray(invites) || invites.length > 100 || invites.some((x) => typeof x !== 'string' || x === me.id)) throw bad('invite_ids');
  checkTime(s, n); if (event) checkLead(s.starts_at, n); checkLevel(s, me);
  const risk = risky(activity, s.level, s.starts_at, s.ends_at); if (risk && b.safety_ack !== true) throw new Fail('safety_ack');
  if (inDark(s.starts_at, s.ends_at) && !needs.includes(HEADLAMP)) needs.push(HEADLAMP);
  withOverlap(me.id, s.starts_at, s.ends_at, id, () => run(`INSERT INTO plans(id,host_id,activity,place_id,meet_text,starts_at,ends_at,level,ascent_m,distance_km,capacity,auto_accept,women_only,shared_cost,needs,note,safety_ack_at,review,review_due_at,published_at,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, me.id, activity, b.place_id, meet, s.starts_at, s.ends_at, s.level, s.ascent_m, s.distance_km, cap, event ? auto : 0, women, cost, JSON.stringify(needs), note,
    risk ? n : null, event ? 'waiting' : null, event ? n + DAY : null, event ? null : n, n));
  for (const u of new Set<string>(invites)) invite(id, me, u);
  return id;
}

/* ---------- ویرایش ---------- */
function patch(p: PlanRow, b: any, me: UserRow) {
  const n = now();
  if (p.cancelled_at || p.ended_at || p.starts_at <= n) throw new Fail('closed');
  if ((b.activity !== undefined && b.activity !== p.activity) || (b.place_id !== undefined && b.place_id !== p.place_id) || (b.women_only !== undefined && !!b.women_only !== !!p.women_only)) throw new Fail('fixed_field');
  const has = (k: string) => b[k] !== undefined, set: Record<string, any> = {}, said: string[] = [];
  const s: Shape = {
    activity: p.activity, starts_at: has('starts_at') ? int(b.starts_at, 'starts_at', 0, 1e11) : p.starts_at, ends_at: has('ends_at') ? int(b.ends_at, 'ends_at', 0, 1e11) : p.ends_at,
    level: has('level') ? (int(b.level, 'level', 1, 3) as 1 | 2 | 3) : p.level,
    ...measure(p.activity, { ascent_m: has('ascent_m') ? b.ascent_m : p.ascent_m, distance_km: has('distance_km') ? b.distance_km : p.distance_km }),
  };
  const moved = s.starts_at !== p.starts_at || s.ends_at !== p.ends_at;
  if (moved) {
    checkTime(s, n);
    if (dayOf(s.starts_at) !== dayOf(p.starts_at)) said.push(`روز برنامه ${dayText(dayOf(s.starts_at), dayOf(n))} شد`);
    if (s.starts_at !== p.starts_at) said.push(`ساعت حرکت از ${hm(p.starts_at)} به ${hm(s.starts_at)} عوض شد`);
    if (s.ends_at !== p.ends_at) said.push(`ساعت برگشت از ${hm(p.ends_at)} به ${hm(s.ends_at)} عوض شد`);
    Object.assign(set, { starts_at: s.starts_at, ends_at: s.ends_at });
  }
  if (s.level !== p.level) { set.level = s.level; said.push(`سطح برنامه ${LEVEL[s.level]} شد`); }
  if (s.ascent_m !== p.ascent_m) { set.ascent_m = s.ascent_m; said.push('صعود مسیر عوض شد'); }
  if (s.distance_km !== p.distance_km) { set.distance_km = s.distance_km; said.push('مسافت مسیر عوض شد'); }
  if (Object.keys(set).length) {
    checkLevel(s, me);
    /* ویرایشی که برنامه را پرخطر کند دوباره تأیید می‌خواهد */
    if (risky(p.activity, s.level, s.starts_at, s.ends_at) && !(p.safety_ack_at && risky(p.activity, p.level, p.starts_at, p.ends_at))) { if (b.safety_ack !== true) throw new Fail('safety_ack'); set.safety_ack_at = n; }
  }
  if (has('meet_text')) { const m = str(b.meet_text, 'meet_text', 3, 120); if (m !== p.meet_text) { set.meet_text = m; said.push(`محل قرار عوض شد: ${m}`); } }
  if (has('shared_cost')) { const c = int(b.shared_cost ?? 0, 'shared_cost', 0, 20000); if (c !== p.shared_cost) { set.shared_cost = c; said.push(c ? `هزینهٔ مشترک ${toman(c)} شد` : 'هزینهٔ مشترک برداشته شد'); } }
  const dark = inDark(s.starts_at, s.ends_at), wasDark = inDark(p.starts_at, p.ends_at);
  /* چراغی که به خاطر تاریکی آمده بود، با روشن شدن مسیر می‌رود */
  const needs = has('needs') ? needsOf(b.needs) : (JSON.parse(p.needs) as string[]).filter((x) => dark || !wasDark || x !== HEADLAMP);
  if (dark && !needs.includes(HEADLAMP)) needs.push(HEADLAMP);
  if (JSON.stringify(needs) !== p.needs) { set.needs = JSON.stringify(needs); said.push(needs.length ? `وسایل لازم: ${joint(needs)}` : 'فهرست وسایل خالی شد'); }
  if (has('note')) { const t = noteOf(b.note); if (t !== p.note) { set.note = t; said.push('توضیح برنامه عوض شد'); } }

  /* ظرفیت */
  let cap = p.capacity, wanted = p.wanted_capacity;
  const asked = has('capacity') ? int(b.capacity, 'capacity', 1, EVENT_MAX) : null;
  if (asked !== null && asked !== p.capacity && asked !== p.wanted_capacity) {
    if (asked < companionIds(p.id).length) throw new Fail('below_members');
    if (p.published_at && asked > p.approved_capacity) { wanted = asked; Object.assign(set, { wanted_capacity: asked, review: 'waiting', review_note: null, review_due_at: n + DAY }); }
    else { cap = asked; Object.assign(set, { capacity: asked }); if (p.wanted_capacity) { wanted = null; Object.assign(set, { wanted_capacity: null, review: null, review_note: null, review_due_at: null }); } if (p.published_at) said.push(`ظرفیت ${fa(asked)} همراه شد`); }
  }
  const event = Math.max(cap, wanted ?? 0) > PLAN_MAX, wasEvent = Math.max(p.capacity, p.wanted_capacity ?? 0) > PLAN_MAX;
  if (event && (!wasEvent || moved || wanted !== p.wanted_capacity || cap > p.capacity)) checkLead(s.starts_at, n);
  const auto = event ? (has('auto_accept') ? flag(b.auto_accept, 'auto_accept') : p.auto_accept) : 0;
  if (auto !== p.auto_accept) set.auto_accept = auto;
  const publish = !p.published_at && cap <= PLAN_MAX;
  if (publish) Object.assign(set, { review: null, review_note: null, review_due_at: null, published_at: n });
  /* رویداد برگشته با اصلاح دوباره به صف اپراتور می‌رود */
  else if (p.review === 'returned' && !('review' in set) && (Object.keys(set).length || !p.published_at)) Object.assign(set, { review: 'waiting', review_note: null, review_due_at: n + DAY });

  const keys = Object.keys(set); if (!keys.length) return;
  withOverlap(me.id, s.starts_at, s.ends_at, p.id, () => run(`UPDATE plans SET ${keys.map((k) => k + '=?').join(',')} WHERE id=?`, ...Object.values(set), p.id));
  const q = planRow(p.id)!;
  if (publish) announceInvites(p.id);
  if (moved) {
    timeChanged(p.id);
    for (const r of all<{ id: string; user_id: string }>("SELECT id,user_id FROM requests WHERE plan_id=? AND status='pending'", p.id)) emit(r.user_id, 'plan_changed', { plan: p.id, ref: r.id, title: newsTitle(q) });
  }
  if ('capacity' in set) closeIfFull(p.id);
  if (said.length && p.published_at) { for (let i = 0, t = said.join('؛ ') + '.'; i < t.length; i += 400) systemMessage(p.id, t.slice(i, i + 400)); tellCompanions(q); }
}

/* ---------- عکس مسیر ---------- */
const routeCount = (id: string) => get<{ c: number }>("SELECT count(*) c FROM media WHERE plan_id=? AND kind='route' AND removed_at IS NULL", id)!.c;
const editable = (p: PlanRow) => { if (p.cancelled_at || p.ended_at || p.starts_at <= now()) throw new Fail('closed'); return p; };
/** چند عکس پشت سر هم یک خبر می‌سازد */
const photosChanged = (p: PlanRow) => {
  if (!companionIds(p.id).length || get('SELECT 1 FROM messages WHERE plan_id=? AND author_id IS NULL AND body=? AND created_at>?', p.id, PHOTOS, now() - 600)) return;
  systemMessage(p.id, PHOTOS); tellCompanions(p);
};
const PHOTOS = 'عکس‌های مسیر عوض شد.';

const inviteRows = (me: UserRow) => all("SELECT i.* FROM invitations i JOIN plans p ON p.id=i.plan_id WHERE i.to_id=? AND i.status='pending' AND p.starts_at>? AND p.cancelled_at IS NULL AND p.ended_at IS NULL ORDER BY p.starts_at", me.id, now())
  .map((i) => invitationView(i, me)).filter((i): i is InvitationView => !!i);

export const routes: Route[] = [
  { method: 'GET', path: '/plans', auth: 'any', run: ({ user }) => ({ items: openPlans(user).map((p) => planCard(p, user)) }) },
  { method: 'POST', path: '/plans', auth: 'user', run: ({ body, me }) => viewOf(write(() => create(body ?? {}, me)), me) },
  { method: 'GET', path: '/plans/:id', auth: 'any', run({ params, user }) { const p = visiblePlan(params.id, user); if (!p) throw new Fail('not_found'); return planView(p, user); } },
  { method: 'PATCH', path: '/plans/:id', auth: 'user', run({ params, body, me }) { write(() => patch(hosted(params.id, me), body ?? {}, me)); return viewOf(params.id, me); } },
  { method: 'GET', path: '/plans/:id/similar', auth: 'any', run({ params, user }) {
    const p = visiblePlan(params.id, user); if (!p) throw new Fail('not_found');
    const region = placeOf(p.place_id)?.region, day = dayOf(p.starts_at);
    const near = (q: PlanRow) => +(q.place_id === p.place_id) * 2 + +(placeOf(q.place_id)?.region === region) + +(dayOf(q.starts_at) === day) * 2 + +(q.level === p.level);
    /* فقط برنامه‌ای که همین بیننده می‌تواند برایش درخواست بدهد؛ نبودِ ورود یا کامل نبودن پروفایل مانع نیست */
    const can = (q: PlanRow) => { const e = cannotRequest(q, user)?.error; return !e || e === 'unauthorized' || e === 'profile_incomplete' || e === 'weekly_cap'; };
    return { items: openPlans(user).filter((q) => q.id !== p.id && q.activity === p.activity && q.host_id !== user?.id && !(user && get("SELECT 1 FROM requests WHERE plan_id=? AND user_id=? AND status IN('pending','accepted')", q.id, user.id)) && can(q))
      .sort((a, b) => near(b) - near(a) || a.starts_at - b.starts_at).slice(0, 5).map((q) => planCard(q, user)) };
  } },
  { method: 'GET', path: '/me/plans', auth: 'user', run({ me }): MyPlans {
    const n = now(), views = (sql: string, ...a: any[]) => all<PlanRow>(sql, ...a).filter((p) => visiblePlan(p.id, me)).map((p) => planView(p, me));
    const by = (st: string) => `SELECT p.* FROM requests r JOIN plans p ON p.id=r.plan_id WHERE r.user_id=? AND ${st} AND p.cancelled_at IS NULL AND p.ended_at IS NULL`;
    return {
      hosting: views('SELECT * FROM plans WHERE host_id=? AND cancelled_at IS NULL AND ended_at IS NULL ORDER BY starts_at', me.id),
      joined: views(by("r.status='accepted'") + ' ORDER BY p.starts_at', me.id),
      waiting: views(by("r.status='pending'") + ' AND r.expires_at>? ORDER BY p.starts_at', me.id, n),
      invitations: inviteRows(me),
      past: views('SELECT p.* FROM members m JOIN plans p ON p.id=m.plan_id WHERE m.user_id=? AND (p.cancelled_at IS NOT NULL OR p.ended_at IS NOT NULL) ORDER BY p.starts_at DESC LIMIT 50', me.id),
    };
  } },
  { method: 'POST', path: '/plans/:id/route-photos', auth: 'user', raw: true, async run({ params, raw, me }) {
    const p = editable(hosted(params.id, me));
    if (!raw.length) throw bad('photo');
    if (routeCount(p.id) >= 3) throw bad('photo', 'max');
    const { saveImage, removeMedia } = await import('./media.ts');
    const id = await saveImage(raw, { owner: me.id, plan: p.id, kind: 'route', audience: null });
    /* دو عکس هم‌زمان نباید از سه بیشتر شود */
    if (routeCount(p.id) > 3) { removeMedia(id, me.id); throw bad('photo', 'max'); }
    write(() => photosChanged(p));
    return viewOf(p.id, me);
  } },
  { method: 'DELETE', path: '/plans/:id/route-photos/:mediaId', auth: 'user', async run({ params, me }) {
    const p = editable(hosted(params.id, me));
    if (!get("SELECT 1 FROM media WHERE id=? AND plan_id=? AND kind='route' AND removed_at IS NULL", params.mediaId, p.id)) throw new Fail('not_found');
    const { removeMedia } = await import('./media.ts');
    write(() => { removeMedia(params.mediaId, me.id); photosChanged(p); });
    return viewOf(p.id, me);
  } },
  { method: 'POST', path: '/plans/:id/cancel', auth: 'user', run({ params, body, me }) {
    const reason = body?.reason as CancelReason; if (!['weather', 'cannot_come', 'too_few'].includes(reason)) throw bad('reason');
    write(() => cancelPlan(hosted(params.id, me).id, reason)); return viewOf(params.id, me);
  } },
  { method: 'POST', path: '/plans/:id/end', auth: 'user', run({ params, me }) { write(() => endPlan(hosted(params.id, me).id, 'host')); return viewOf(params.id, me); } },
  { method: 'DELETE', path: '/plans/:id/members/:userId', auth: 'user', run({ params, me }) { write(() => leavePlan(hosted(params.id, me).id, params.userId, 'removed')); return viewOf(params.id, me); } },
  { method: 'POST', path: '/plans/:id/leave', auth: 'user', run({ params, me }) { write(() => leavePlan(params.id, me.id, 'left')); return viewOf(params.id, me); } },
  { method: 'POST', path: '/plans/:id/time-choice', auth: 'user', run({ params, body, me }) {
    if (typeof body?.keep !== 'string') throw bad('keep');
    write(() => chooseTime(params.id, me.id, body.keep)); return viewOf(params.id, me);
  } },
];
