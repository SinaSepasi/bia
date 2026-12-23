/** پیوستن، جدا شدن، لغو و پایان فقط از همین فایل. همه داخل tx صدا زده می‌شوند و خودشان خبر می‌دهند. (سرور ۱) */
import { DAY, HOUR, expiresAt, telIn } from '../../shared/rules.ts';
import type { ApiError, EventType } from '../../shared/contract.ts';
import { cannotRequest, companionIds, newsTitle, overlapping, planRow, titleOf, userRow, visiblePlan, type PlanRow, type RequestRow } from './access.ts';
import { now as clock } from './clock.ts';
import { all, get, newId, run, tx } from './db.ts';
import { emit } from './events.ts';
import { Fail } from './http.ts';

const requestRow = (id: string) => get<RequestRow>('SELECT * FROM requests WHERE id=?', id);
const planOr404 = (id: string): PlanRow => { const p = planRow(id); if (!p) throw new Fail('not_found'); return p; };
const tell = (user: string, type: EventType, p: PlanRow, ref: string | null = null) => emit(user, type, { plan: p.id, ref, title: newsTitle(p) });
const throwIf = (e: ApiError | null) => { if (e) throw new Fail(e.error, e.detail); };
/** خطای overlap تریگر را با نام برنامهٔ خود همین آدم کامل می‌کند */
export function withOverlap<T>(userId: string, starts: number, ends: number, except: string, fn: () => T): T {
  try { return fn(); } catch (e: any) {
    if (!(e instanceof Fail) && /\boverlap\b/.test(e?.message ?? '')) { const o = overlapping(userId, starts, ends, except); throw new Fail('overlap', o ? { plan_title: titleOf(o), plan_id: o.id } : undefined); }
    throw e;
  }
}
/** وقت این آدم در این برنامه آزاد شد: انتخاب‌های بازِ مربوط به آن دیگر معنا ندارد */
const freed = (planId: string, userId: string) => run('DELETE FROM time_conflicts WHERE user_id=? AND (plan_id=? OR other_plan_id=?)', userId, planId, planId);
/** چه کسی مسدود کرده؛ خبر فقط به طرف مقابل می‌رود */
const blockedBy = (by: string, whom: string) => !!get('SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?', by, whom);

/** پیام خود اپ در گفت‌وگوی گروه */
export const systemMessage = (planId: string, body: string): void => { run('INSERT INTO messages(plan_id,body,created_at) VALUES(?,?,?)', planId, body.slice(0, 400), clock()); };

/** اول هر نوشتن: درخواست‌های مهلت‌گذشته را expired می‌کند و همراهی‌هایی را که تا مهلت انتخاب نشده‌اند می‌بندد */
export const sweep = (now: number = clock()): void => {
  if (!get("SELECT 1 FROM requests WHERE status='pending' AND expires_at<=? UNION ALL SELECT 1 FROM time_conflicts WHERE decide_by<=? LIMIT 1", now, now)) return;
  tx(() => {
    for (const r of all<RequestRow>("SELECT * FROM requests WHERE status='pending' AND expires_at<=?", now)) {
      run("UPDATE requests SET status='expired',decided_at=? WHERE id=?", now, r.id); freed(r.plan_id, r.user_id);
      tell(r.user_id, 'request_expired', planOr404(r.plan_id), r.id);
    }
    for (const c of all<{ plan_id: string; user_id: string }>('SELECT DISTINCT plan_id,user_id FROM time_conflicts WHERE decide_by<=?', now)) {
      if (!get('SELECT 1 FROM time_conflicts WHERE plan_id=? AND user_id=?', c.plan_id, c.user_id)) continue;
      const p = planOr404(c.plan_id);
      if (!p.ended_at && !p.cancelled_at && get("SELECT 1 FROM requests WHERE plan_id=? AND user_id=? AND status='accepted'", c.plan_id, c.user_id)) leavePlan(c.plan_id, c.user_id, 'time_conflict');
      else freed(c.plan_id, c.user_id);
    }
  });
};

/** اگر جا پر شده، بقیهٔ منتظرها همان لحظه بسته می‌شوند */
export const closeIfFull = (planId: string): void => {
  const p = planOr404(planId); if (companionIds(planId).length < p.capacity) return;
  for (const r of all<{ id: string }>("SELECT id FROM requests WHERE plan_id=? AND status='pending'", planId)) closeRequest(r.id, 'full');
};

function accept(r: RequestRow, p: PlanRow) {
  run("UPDATE requests SET status='accepted',decided_at=? WHERE id=?", clock(), r.id);
  closeIfFull(p.id);
}
export const acceptRequest = (requestId: string): void => tx(() => {
  const r = requestRow(requestId); if (!r) throw new Fail('not_found');
  if (r.status === 'full' || r.status === 'expired') throw new Fail(r.status);
  if (r.status !== 'pending') throw new Fail('not_pending');
  const p = planOr404(r.plan_id);
  if (p.cancelled_at || p.ended_at || !p.published_at) throw new Fail('closed');
  /* نام برنامهٔ دیگر متقاضی به برگزارکننده گفته نمی‌شود؛ پس اینجا overlap جزئیات ندارد */
  accept(r, p);
  run("UPDATE invitations SET status='closed',decided_at=? WHERE plan_id=? AND to_id=? AND status='pending'", clock(), p.id, r.user_id);
  tell(r.user_id, 'request_accepted', p, r.id);
});

/** همراه از برنامه بیرون می‌رود؛ how: left انصراف، removed کنار گذاشته، blocked مسدودی، closed بستن حساب، time_conflict. برنامهٔ شروع‌شده با blocked و closed قطع نمی‌شود. */
export const leavePlan = (planId: string, userId: string, how: 'left' | 'removed' | 'blocked' | 'closed' | 'time_conflict'): void => tx(() => {
  const p = planOr404(planId), r = get<RequestRow>("SELECT * FROM requests WHERE plan_id=? AND user_id=? AND status='accepted'", planId, userId);
  if (!r) throw new Fail('not_found');
  const over = !!(p.cancelled_at || p.ended_at), started = p.starts_at <= clock();
  if (over || (started && how !== 'time_conflict')) { if (how === 'blocked' || how === 'closed') return; throw new Fail('closed'); }
  run('UPDATE requests SET status=?,decided_at=? WHERE id=?', how, clock(), r.id); freed(planId, userId);
  run("UPDATE invitations SET status='closed',decided_at=? WHERE plan_id=? AND from_id=? AND status='pending'", clock(), planId, userId);
  if (how === 'removed') tell(userId, 'member_removed', p, r.id);
  else if (how === 'time_conflict') { tell(userId, 'membership_closed', p, r.id); tell(p.host_id, 'member_left', p, r.id); }
  else if (how === 'blocked') {
    const byHost = blockedBy(p.host_id, userId), byUser = blockedBy(userId, p.host_id);
    if (byHost || !byUser) tell(userId, 'membership_closed', p, r.id);
    if (byUser || !byHost) tell(p.host_id, 'member_left', p, r.id);
  } else tell(p.host_id, 'member_left', p, r.id);
});

export const closeRequest = (requestId: string, how: 'rejected' | 'withdrawn' | 'blocked' | 'closed' | 'time_conflict' | 'full'): void => tx(() => {
  const r = requestRow(requestId); if (!r) throw new Fail('not_found');
  if (r.status !== 'pending') throw new Fail(r.status === 'expired' ? 'expired' : 'not_pending');
  const p = planOr404(r.plan_id);
  run('UPDATE requests SET status=?,decided_at=? WHERE id=?', how, clock(), r.id); freed(p.id, r.user_id);
  if (how === 'rejected') tell(r.user_id, 'request_rejected', p, r.id);
  else if (how === 'full') tell(r.user_id, 'request_full', p, r.id);
  else if (how === 'time_conflict') tell(r.user_id, 'request_time_conflict', p, r.id);
  else if (how === 'withdrawn') tell(p.host_id, 'request_withdrawn', p, r.id);
  else {
    const byUser = how === 'blocked' && blockedBy(r.user_id, p.host_id), byHost = how === 'blocked' && blockedBy(p.host_id, r.user_id);
    if (!byUser || byHost) tell(r.user_id, 'request_closed', p, r.id);
    if (!byHost || byUser) tell(p.host_id, 'request_withdrawn', p, r.id);
  }
});

const REASON = { weather: 'هوا بد است', cannot_come: 'برگزارکننده نمی‌تواند بیاید', too_few: 'تعداد کم است' };
/** لغو: منتظرها بسته می‌شوند، همراه‌ها خبر می‌گیرند و وقت همه آزاد می‌شود. عضویت‌ها می‌مانند تا گفت‌وگوی گروه ۳۰ روز دیده شود. */
export const cancelPlan = (planId: string, reason: 'weather' | 'cannot_come' | 'too_few' | 'operator'): void => tx(() => {
  const p = planOr404(planId), n = clock();
  if (p.cancelled_at || p.ended_at || (reason !== 'operator' && p.starts_at <= n)) throw new Fail('closed');
  run('UPDATE plans SET cancelled_at=?,cancel_reason=?,review=NULL,review_due_at=NULL,wanted_capacity=NULL,auto_accept=CASE WHEN capacity>10 THEN auto_accept ELSE 0 END WHERE id=?', n, reason, planId);
  for (const r of all<RequestRow>("SELECT * FROM requests WHERE plan_id=? AND status IN('pending','accepted')", planId)) {
    if (r.status === 'pending') run("UPDATE requests SET status='closed',decided_at=? WHERE id=?", n, r.id);
    tell(r.user_id, 'plan_cancelled', p, r.id);
  }
  run("UPDATE invitations SET status='closed',decided_at=? WHERE plan_id=? AND status='pending'", n, planId);
  run('DELETE FROM time_conflicts WHERE plan_id=? OR other_plan_id=?', planId, planId);
  if (p.published_at) systemMessage(planId, reason === 'operator' ? 'برنامه لغو شد.' : `برنامه لغو شد: ${REASON[reason]}.`);
  if (reason === 'operator') tell(p.host_id, 'plan_cancelled', p);
});

export const endPlan = (planId: string, by: 'host' | 'auto'): void => tx(() => {
  const p = planOr404(planId), n = clock();
  if (p.cancelled_at || p.ended_at || !p.published_at) throw new Fail('closed');
  if (p.starts_at > n) throw new Fail('not_now');
  sweep(n);
  run('UPDATE plans SET ended_at=?,ended_by=? WHERE id=?', n, by, planId);
  run("UPDATE invitations SET status='closed',decided_at=? WHERE plan_id=? AND status='pending'", n, planId);
  run('DELETE FROM time_conflicts WHERE plan_id=? OR other_plan_id=?', planId, planId);
  const ids = companionIds(planId);
  for (const u of [p.host_id, ...ids]) {
    if (u !== p.host_id || by === 'auto') tell(u, 'plan_ended', p);
    /* صفحهٔ امتیاز فقط برای حاضری باز می‌شود که طرف مقابلش هم حاضر بوده */
    if (get('SELECT 1 FROM attended a JOIN attended b ON b.plan_id=a.plan_id AND b.role<>a.role WHERE a.plan_id=? AND a.user_id=?', planId, u)) tell(u, 'rating_open', p);
  }
});

function insertRequest(p: PlanRow, userId: string, via: 'request' | 'invite'): string {
  const id = newId(), n = clock(), exp = expiresAt(n, p.starts_at);
  withOverlap(userId, p.starts_at, p.ends_at, p.id, () => run('INSERT INTO requests(id,plan_id,user_id,via,created_at,expires_at,remind_at) VALUES(?,?,?,?,?,?,?)', id, p.id, userId, via, n, exp, n + Math.floor((exp - n) / 2)));
  return id;
}
const activeOf = (planId: string, userId: string) => get<RequestRow>("SELECT * FROM requests WHERE plan_id=? AND user_id=? AND status IN('pending','accepted')", planId, userId);

/** عضو کردن مستقیم با دعوت برگزارکننده؛ همان قاعده‌های ظرفیت و هم‌زمانی. خبر برگزارکننده (invitation_accepted) را ماژول دعوت می‌فرستد. */
export const joinByInvite = (planId: string, userId: string): void => tx(() => {
  const p = planOr404(planId), old = activeOf(planId, userId);
  if (old?.status === 'accepted') return;
  const id = old?.id ?? insertRequest(p, userId, 'invite');
  withOverlap(userId, p.starts_at, p.ends_at, planId, () => accept(requestRow(id)!, p));
});

/** درخواست منتظر می‌سازد و برگزارکننده را خبر می‌کند؛ شناسهٔ درخواست را برمی‌گرداند. درخواست بازِ قبلی دوباره ساخته نمی‌شود. */
export const createRequest = (planId: string, userId: string, text: string, via: 'request' | 'invite'): string => tx(() => {
  const me = userRow(userId), p = me && visiblePlan(planId, me);
  if (!p || p.host_id === userId) throw new Fail('not_found');
  const old = activeOf(planId, userId); if (old) return old.id;
  const body = (text ?? '').trim();
  if (body.length > 400) throw new Fail('bad_input', { field: 'text' }, 400);
  if (telIn(body)) throw new Fail('phone_in_text', { field: 'text' });
  throwIf(cannotRequest(p, me, via));
  const id = insertRequest(p, userId, via);
  if (body) run('INSERT INTO messages(request_id,author_id,body,created_at) VALUES(?,?,?,?)', id, userId, body, clock());
  if (p.auto_accept && p.capacity > 10) { acceptRequest(id); tell(p.host_id, 'member_joined', p, id); } else tell(p.host_id, 'request_new', p, id);
  return id;
});

const decideBy = (n: number, a: number, b: number) => { const first = Math.min(...[a, b].filter((s) => s > n)); return first - n > 3 * HOUR ? first - 3 * HOUR : first; };
/** بعد از عوض شدن ساعت در پایگاه: هم‌زمانی منتظرها و همراه‌ها و مهلت‌های تازه (بخش ۳.۲). خبر plan_changed با خود ویرایش است. */
export const timeChanged = (planId: string): void => tx(() => {
  const p = planOr404(planId), n = clock();
  for (const r of all<RequestRow>("SELECT * FROM requests WHERE plan_id=? AND status='pending'", planId)) {
    if (overlapping(r.user_id, p.starts_at, p.ends_at, planId)) { closeRequest(r.id, 'time_conflict'); continue; }
    const exp = Math.min(r.created_at + DAY, p.starts_at - n <= 3 * HOUR ? p.starts_at : p.starts_at - 3 * HOUR);
    run('UPDATE requests SET expires_at=?,remind_at=? WHERE id=?', exp, r.created_at + Math.floor((exp - r.created_at) / 2), r.id);
  }
  run('DELETE FROM time_conflicts WHERE plan_id=?', planId);
  for (const c of all<{ plan_id: string; user_id: string }>('SELECT plan_id,user_id FROM time_conflicts WHERE other_plan_id=?', planId)) {
    const o = planOr404(c.plan_id);
    if (o.starts_at < p.ends_at && o.ends_at > p.starts_at) run('UPDATE time_conflicts SET decide_by=? WHERE plan_id=? AND user_id=? AND other_plan_id=?', decideBy(n, o.starts_at, p.starts_at), c.plan_id, c.user_id, planId);
    else run('DELETE FROM time_conflicts WHERE plan_id=? AND user_id=? AND other_plan_id=?', c.plan_id, c.user_id, planId);
  }
  for (const u of companionIds(planId)) {
    let asked = false;
    for (const o of all<{ plan_id: string; starts_at: number }>('SELECT plan_id,starts_at FROM busy WHERE user_id=? AND plan_id<>? AND starts_at<? AND ends_at>?', u, planId, p.ends_at, p.starts_at)) {
      if (get('SELECT 1 FROM time_conflicts WHERE plan_id=? AND user_id=? AND other_plan_id=?', o.plan_id, u, planId)) continue;
      run('INSERT INTO time_conflicts(plan_id,user_id,other_plan_id,decide_by) VALUES(?,?,?,?)', planId, u, o.plan_id, decideBy(n, p.starts_at, o.starts_at)); asked = true;
    }
    if (asked) tell(u, 'time_choice', p);
  }
});
/** انتخاب همراه بین برنامهٔ تغییرکرده و برنامهٔ دیگر */
export const chooseTime = (planId: string, userId: string, keep: string): void => tx(() => {
  const others = all<{ other_plan_id: string }>('SELECT other_plan_id FROM time_conflicts WHERE plan_id=? AND user_id=?', planId, userId).map((c) => c.other_plan_id);
  if (!others.length) throw new Fail('not_found');
  if (keep !== planId) { if (!others.includes(keep)) throw new Fail('bad_input', { field: 'keep' }, 400); return leavePlan(planId, userId, 'left'); }
  for (const o of others) {
    const r = activeOf(o, userId);
    if (planOr404(o).host_id === userId) cancelPlan(o, 'cannot_come');
    else if (r?.status === 'pending') closeRequest(r.id, 'withdrawn');
    else if (r) leavePlan(o, userId, 'left');
    freed(o, userId);
  }
});
