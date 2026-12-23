/** تنها جایی که جواب‌های مربوط به آدم و برنامه ساخته می‌شود. هیچ ماژولی ردیف خام users یا plans را بیرون نمی‌دهد. (سرور ۱) */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { UserRow } from './http.ts';
import type { Activity, Answers, ApiError, CancelReason, CostShare, InvitationView, Level, MyRequest, PersonFull, PersonMini, PersonPublic, PlanCard, PlanState, PlanView, RequestForHost, RequestStatus } from '../../shared/contract.ts';
import { ACTIVITY, DAY, HOUR, WEEKDAY, WEEKLY_REQUESTS, commonOf, dayOf, hourOf, partOf, share, weekdayOf } from '../../shared/rules.ts';
import { fa, planTitle } from '../../shared/format.ts';
import { placeOf } from '../../shared/places.ts';
import { DATA, all, get } from './db.ts';
import { now } from './clock.ts';
export interface PlanRow { id: string; host_id: string; activity: 'hike' | 'walk' | 'run'; place_id: string; meet_text: string; starts_at: number; ends_at: number; level: 1 | 2 | 3; ascent_m: number | null; distance_km: number | null; capacity: number; approved_capacity: number; wanted_capacity: number | null; auto_accept: number; women_only: number; shared_cost: number; needs: string; note: string; safety_ack_at: number | null; review: string | null; review_note: string | null; review_due_at: number | null; published_at: number | null; cancelled_at: number | null; cancel_reason: string | null; ended_at: number | null; ended_by: string | null; chat_notice_at: number | null; chat_purged_at: number | null; created_at: number }
export interface RequestRow { id: string; plan_id: string; user_id: string; via: 'request' | 'invite'; status: RequestStatus; created_at: number; expires_at: number; remind_at: number; reminded_at: number | null; decided_at: number | null }

/* ---------- آدم ---------- */
export const userRow = (id: string) => get<UserRow>('SELECT * FROM users WHERE id=?', id);
/** مسدودی در هر جهت */
export const blocked = (a: string, b: string): boolean => a !== b && !!get('SELECT 1 FROM blocked_pairs WHERE x=? AND y=?', a, b);
/** دو نفر الان در یک برنامهٔ در جریان‌اند که یکی‌شان برگزارکننده است؛ مسدودی آن را قطع نمی‌کند */
const runningPair = (a: string, b: string) => !!get(`SELECT 1 FROM plans p JOIN requests r ON r.plan_id=p.id AND r.status='accepted'
  WHERE p.cancelled_at IS NULL AND p.ended_at IS NULL AND p.starts_at<=? AND ((p.host_id=? AND r.user_id=?) OR (p.host_id=? AND r.user_id=?))`, now(), a, b, b, a);
/** هر دو به هم «بله» گفته‌اند و هیچ‌کدام برنداشته */
export const areCompanions = (a: string, b: string): boolean => {
  const [x, y] = a < b ? [a, b] : [b, a];
  return !!get('SELECT 1 FROM companions WHERE user_a=? AND user_b=? AND a_yes_at IS NOT NULL AND b_yes_at IS NOT NULL AND a_no_at IS NULL AND b_no_at IS NULL', x, y);
};
/** تعداد گزارش‌دهنده‌های مزاحمت یا رفتار خطرناک باز */
export const openReporters = (id: string) => get<{ reporters: number }>('SELECT reporters FROM limited WHERE user_id=?', id)?.reporters ?? 0;
/** اجازهٔ دیدن ستون دوم */
export const canSeeFull = (viewer: UserRow | null, id: string): boolean => {
  if (!viewer) return false;
  if (viewer.id === id) return true;
  if (blocked(viewer.id, id) && !runningPair(viewer.id, id)) return false;
  return !!get(`SELECT 1 FROM requests r JOIN plans p ON p.id=r.plan_id WHERE
    (p.host_id=? AND r.user_id=? AND (r.status='accepted' OR (r.status='pending' AND r.expires_at>?)))
    OR (p.host_id=? AND r.user_id=? AND r.status='accepted') LIMIT 1`, viewer.id, id, now(), id, viewer.id);
};
const canSeePhoto = (viewer: UserRow | null | undefined, id: string) => !!viewer && (canSeeFull(viewer, id) || areCompanions(viewer.id, id)
  || !!get('SELECT 1 FROM members a JOIN members b ON b.plan_id=a.plan_id WHERE a.user_id=? AND b.user_id=? LIMIT 1', viewer.id, id));
/**
 * نام کوچک و عکس. عکس فقط وقتی می‌آید که بیننده اجازه‌اش را دارد (خودش، هم‌برنامه، متقاضی، همراه).
 * طرف مسدودی «یک همراه» با شناسهٔ خالی می‌شود. بدون viewer: نام واقعی و بدون عکس (برای فهرست مسدودها و اپراتور).
 */
export const mini = (id: string, viewer?: UserRow | null): PersonMini => {
  if (viewer && blocked(viewer.id, id) && !runningPair(viewer.id, id)) return { id: '', name: 'یک همراه', photo: null };
  const u = userRow(id);
  return { id, name: u?.first_name ?? '', photo: u?.photo_id && canSeePhoto(viewer, id) ? fileUrl(u.photo_id) : null };
};
/** سال شمسی همین لحظه */
export const persianYear = () => parseInt(new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', timeZone: 'Asia/Tehran' }).format(new Date(now() * 1000)), 10);
export const ageOf = (u: { birth_year: number | null }) => (u.birth_year == null ? null : persianYear() - u.birth_year);
const json = <T>(s: string | null | undefined, d: T): T => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
export const levelOf = (u: UserRow, a: Activity): Level | null => json<Partial<Record<Activity, Level>>>(u.levels, {})[a] ?? null;
export const personPublic = (id: string, viewer: UserRow | null): PersonPublic => {
  const u = userRow(id)!, n = now(), age = ageOf(u), low = age == null ? 0 : Math.floor(age / 5) * 5;
  const answers = json<Answers>(u.answers, [null, null, null]), interests = json<string[]>(u.interests, []);
  const r = get<{ a: number | null; c: number }>('SELECT avg(stars) a, count(*) c FROM ratings_due WHERE ratee_id=? AND reveal_at<=?', id, n)!;
  /* برنامه‌ای که هیچ همراهی نداشته در عدد حضور نمی‌آید */
  const has = "EXISTS(SELECT 1 FROM requests q WHERE q.plan_id=m.plan_id AND q.status='accepted')";
  const of = get<{ c: number }>(`SELECT count(*) c FROM members m JOIN plans p ON p.id=m.plan_id WHERE m.user_id=? AND p.ended_at IS NOT NULL AND ${has}`, id)!.c;
  const at = get<{ c: number; h: number | null }>(`SELECT count(*) c, sum(m.role='host') h FROM attended m WHERE m.user_id=? AND ${has}`, id)!;
  return {
    ...mini(id, viewer), name: u.first_name, id,
    rating: r.a == null ? null : Math.round(r.a * 10) / 10, rating_count: r.c, plans_count: at.c, hosted_count: at.h ?? 0, attended: at.c, attended_of: of,
    levels: json(u.levels, {}), answers, interests, age_range: age == null ? null : fa(`${low} تا ${low + 4}`),
    /* نظر بدون نام نویسنده و بدون محل برنامه (بند ۵.۵)؛ زمان هم فقط روز است */
    comments: all<{ stars: number; comment: string; activity: Activity; reveal_at: number }>(
      "SELECT d.stars,d.comment,p.activity,d.reveal_at FROM ratings_due d JOIN plans p ON p.id=d.plan_id WHERE d.ratee_id=? AND d.reveal_at<=? AND trim(d.comment)<>'' ORDER BY d.reveal_at DESC LIMIT 30", id, n)
      .map((c) => ({ stars: c.stars, text: c.comment, plan_title: ACTIVITY[c.activity], at: Math.floor(c.reveal_at / DAY) * DAY, by: null })),
    common: viewer && viewer.id !== id ? commonOf(json<Answers>(viewer.answers, [null, null, null]), answers, json<string[]>(viewer.interests, []), interests) : [],
  };
};
/** ستون دوم. صدازننده باید پیشتر canSeeFull را سنجیده باشد. */
export const personFull = (id: string, viewer: UserRow | null): PersonFull => {
  const u = userRow(id)!;
  return { ...personPublic(id, viewer), age: ageOf(u), job: u.job, neighborhood: u.neighborhood, free_days: json(u.free_days, []), places: json(u.places, []) };
};

/* ---------- برنامه ---------- */
export const planRow = (id: string): PlanRow | undefined => get<PlanRow>('SELECT * FROM plans WHERE id=?', id);
/** عنوان کوتاه مثل «کوه‌پیمایی درکه» */
export const titleOf = (p: Pick<PlanRow, 'activity' | 'place_id'>): string => planTitle(ACTIVITY[p.activity], placeOf(p.place_id)?.name ?? '');
/** عنوان خبر مثل «کوه‌پیمایی درکه، پنجشنبه»؛ هیچ‌وقت ساعت ندارد */
export const newsTitle = (p: Pick<PlanRow, 'activity' | 'place_id' | 'starts_at'>): string => `${titleOf(p)}، ${WEEKDAY[weekdayOf(dayOf(p.starts_at))]}`;
export const isMember = (planId: string, userId: string): 'host' | 'companion' | null => get<{ role: 'host' | 'companion' }>('SELECT role FROM members WHERE plan_id=? AND user_id=?', planId, userId)?.role ?? null;
/** شناسهٔ همراه‌های پذیرفته‌شده، بدون برگزارکننده */
export const companionIds = (planId: string): string[] => all<{ user_id: string }>("SELECT user_id FROM requests WHERE plan_id=? AND status='accepted' ORDER BY decided_at,id", planId).map((r) => r.user_id);
/** اعضای فعلی، با برگزارکننده */
export const memberIds = (planId: string): string[] => { const p = planRow(planId); return p ? [p.host_id, ...companionIds(planId)] : []; };
export const stateOf = (p: PlanRow, taken = companionIds(p.id).length): PlanState =>
  p.cancelled_at ? 'cancelled' : p.ended_at ? 'ended' : !p.published_at ? (p.review === 'returned' ? 'returned' : 'waiting_review') : p.starts_at <= now() ? 'running' : taken >= p.capacity ? 'full' : 'open';
const canSeePlan = (p: PlanRow, viewer: UserRow | null): boolean => {
  if (viewer?.id === p.host_id) return true;
  if (!p.published_at) return false;
  if (p.women_only && viewer?.gender !== 'f') return false;
  return !(viewer && blocked(viewer.id, p.host_id) && !(isMember(p.id, viewer.id) && p.starts_at <= now() && !p.ended_at && !p.cancelled_at));
};
/** دیده شدن برنامه برای بیننده: انتشار، ویژهٔ خانم‌ها، مسدودی. نبود = undefined */
export const visiblePlan = (id: string, viewer: UserRow | null): PlanRow | undefined => { const p = planRow(id); return p && canSeePlan(p, viewer) ? p : undefined; };
/** همهٔ برنامه‌های باز و قابل دیدن برای بیننده، نزدیک‌ترین اول. برنامهٔ پر هم هست (state = full). */
export const openPlans = (viewer: UserRow | null): PlanRow[] =>
  all<PlanRow>('SELECT * FROM plans WHERE published_at IS NOT NULL AND cancelled_at IS NULL AND ended_at IS NULL AND starts_at>? ORDER BY starts_at,id', now()).filter((p) => canSeePlan(p, viewer));
export const planCard = (p: PlanRow, viewer: UserRow | null): PlanCard => {
  const taken = companionIds(p.id).length, host = personPublic(p.host_id, viewer);
  return {
    id: p.id, title: titleOf(p), activity: p.activity, place_id: p.place_id, day: dayOf(p.starts_at), part: partOf(hourOf(p.starts_at)), level: p.level,
    ascent_m: p.ascent_m, distance_km: p.distance_km, capacity: p.capacity, left: Math.max(0, p.capacity - taken), companions_count: taken,
    is_event: p.capacity > 10, auto_accept: !!p.auto_accept && p.capacity > 10, women_only: !!p.women_only, shared_cost: p.shared_cost, state: stateOf(p, taken),
    host, common: host.common,
  };
};
/** برنامهٔ دیگرِ همین آدم که با این بازه روی هم می‌افتد. درخواست مهلت‌گذشته حساب نمی‌شود. */
export const overlapping = (userId: string, starts: number, ends: number, except = ''): PlanRow | undefined =>
  get<PlanRow>(`SELECT p.* FROM busy b JOIN plans p ON p.id=b.plan_id WHERE b.user_id=? AND b.plan_id<>? AND b.starts_at<? AND b.ends_at>?
    AND NOT EXISTS(SELECT 1 FROM requests r WHERE r.plan_id=b.plan_id AND r.user_id=b.user_id AND r.status='pending' AND r.expires_at<=?) ORDER BY b.starts_at LIMIT 1`, userId, except, ends, starts, now());
/** چرا این آدم الان نمی‌تواند درخواست بدهد؛ بدون نوشتن چیزی. null = می‌تواند. */
export const cannotRequest = (p: PlanRow, viewer: UserRow | null, via: 'request' | 'invite' = 'request'): ApiError | null => {
  const n = now();
  if (!p.published_at || p.cancelled_at || p.ended_at || p.starts_at <= n) return { error: 'closed' };
  if (openReporters(p.host_id)) return { error: 'not_taking' };
  if (viewer && via === 'request' && get("SELECT 1 FROM requests WHERE plan_id=? AND user_id=? AND status IN('rejected','removed')", p.id, viewer.id)) return { error: 'refused_before' };
  if (companionIds(p.id).length >= p.capacity) return { error: 'full' };
  if (!viewer) return { error: 'unauthorized' };
  const missing = [...(levelOf(viewer, p.activity) ? [] : ['level']), ...(json<Answers>(viewer.answers, [null, null, null]).some((a) => a != null) ? [] : ['answers'])];
  if (missing.length) return { error: 'profile_incomplete', detail: { missing } };
  const o = overlapping(viewer.id, p.starts_at, p.ends_at, p.id);
  if (o) return { error: 'overlap', detail: { plan_title: titleOf(o), plan_id: o.id } };
  if (via === 'request') {
    const week = all<{ created_at: number }>("SELECT created_at FROM requests WHERE user_id=? AND via='request' AND status<>'expired' AND NOT(status='pending' AND expires_at<=?) AND created_at>? ORDER BY created_at", viewer.id, n, n - 7 * DAY);
    if (week.length >= WEEKLY_REQUESTS) return { error: 'weekly_cap', detail: { free_at: week[week.length - WEEKLY_REQUESTS].created_at + 7 * DAY } };
  }
  return null;
};
const maskStatus = (r: RequestRow): RequestStatus => (r.status === 'blocked' ? 'closed' : r.status === 'pending' && r.expires_at <= now() ? 'expired' : r.status);
/** درخواست‌های منتظر جواب، برای برگزارکننده */
export const pendingForHost = (p: PlanRow, host: UserRow): RequestForHost[] =>
  all<RequestRow>("SELECT * FROM requests WHERE plan_id=? AND status='pending' AND expires_at>? ORDER BY expires_at,id", p.id, now()).map((r) => {
    const seen = get<{ last_id: number }>('SELECT last_id FROM thread_seen WHERE user_id=? AND thread=?', host.id, `request:${r.id}`)?.last_id ?? 0;
    return {
      id: r.id, status: r.status, created_at: r.created_at, expires_at: r.expires_at, user: personFull(r.user_id, host),
      first_message: get<{ body: string }>('SELECT body FROM messages WHERE request_id=? AND author_id=? ORDER BY id LIMIT 1', r.id, r.user_id)?.body ?? '',
      unread: get<{ c: number }>('SELECT count(*) c FROM messages WHERE request_id=? AND author_id<>? AND id>?', r.id, host.id, seen)!.c,
    };
  });
/** کارت دعوت برای گیرنده */
export const invitationView = (i: { id: string; plan_id: string; from_id: string; status: InvitationView['status'] }, viewer: UserRow): InvitationView | null => {
  const p = visiblePlan(i.plan_id, viewer);
  return p && !blocked(viewer.id, i.from_id) ? { id: i.id, plan: planCard(p, viewer), from: mini(i.from_id, viewer), status: i.status, from_host: i.from_id === p.host_id } : null;
};
const costOf = (p: PlanRow, taken: number, member: boolean): CostShare | null => {
  if (!p.shared_cost) return null;
  const a = share(p.shared_cost, Math.min(taken + (member ? 1 : 2), p.capacity + 1)), b = share(p.shared_cost, p.capacity + 1);
  return { total: p.shared_cost, now: a.value, now_exact: a.exact, full: b.value, full_exact: b.exact };
};
/** گفت‌وگوی گروه تا ۳۰ روز بعد از پایان یا لغو باز است */
export const chatOpen = (p: PlanRow) => { const over = p.cancelled_at ?? p.ended_at; return !p.chat_purged_at && !!p.published_at && (!over || now() < over + 30 * DAY); };
const privateOf = (p: PlanRow, me: UserRow, ids: string[]): PlanView['private'] => {
  const n = now(), role = isMember(p.id, me.id);
  const tc = get<{ other_plan_id: string; decide_by: number }>('SELECT other_plan_id,decide_by FROM time_conflicts WHERE plan_id=? AND user_id=? ORDER BY decide_by LIMIT 1', p.id, me.id);
  const other = tc && planRow(tc.other_plan_id);
  const ns = get<{ id: string; status: 'open' | 'confirmed' | 'denied'; answer_by: number }>('SELECT id,status,answer_by FROM no_shows WHERE plan_id=? AND absent_id=?', p.id, me.id);
  return {
    starts_at: p.starts_at, ends_at: p.ends_at, meet_text: p.meet_text, host: personFull(p.host_id, me), companions: ids.map((i) => mini(i, me)),
    chat_open: chatOpen(p), time_conflict: tc && other ? { other_plan_id: other.id, other_title: titleOf(other), decide_by: tc.decide_by } : null,
    can_media: !p.cancelled_at && !!p.published_at && p.starts_at <= n && (!p.ended_at || n <= p.ended_at + 3 * DAY),
    can_rate: !!p.ended_at && n <= p.ended_at + 3 * DAY && !!get(`SELECT 1 FROM attended a JOIN attended b ON b.plan_id=a.plan_id AND b.role<>a.role WHERE a.plan_id=? AND a.user_id=?
      AND NOT EXISTS(SELECT 1 FROM ratings r WHERE r.plan_id=a.plan_id AND r.rater_id=a.user_id AND r.ratee_id=b.user_id)
      AND NOT EXISTS(SELECT 1 FROM blocked_pairs WHERE x=a.user_id AND y=b.user_id)`, p.id, me.id),
    can_no_show: !!role && ids.length > 0 && !p.cancelled_at && !!p.published_at && p.starts_at <= n && (!p.ended_at || n <= p.ended_at + DAY), my_no_show: ns ?? null,
    filed_no_shows: all<{ user_id: string; status: 'open' | 'confirmed' | 'denied' }>('SELECT n.absent_id user_id,n.status FROM no_shows n JOIN no_show_claims c ON c.no_show_id=n.id WHERE n.plan_id=? AND c.by_id=? ORDER BY n.created_at,n.id', p.id, me.id),
  };
};
export const planView = (p: PlanRow, viewer: UserRow | null): PlanView => {
  const ids = companionIds(p.id), member = viewer ? isMember(p.id, viewer.id) : null, n = now();
  const mine = viewer && member !== 'host' ? get<RequestRow>("SELECT * FROM requests WHERE plan_id=? AND user_id=? ORDER BY (status IN('pending','accepted')) DESC, created_at DESC, rowid DESC LIMIT 1", p.id, viewer.id) : undefined;
  const my: MyRequest | null = mine ? { id: mine.id, status: maskStatus(mine), created_at: mine.created_at, expires_at: mine.expires_at } : null;
  const waiting = my?.status === 'pending', why = member || waiting ? null : cannotRequest(p, viewer), lv = viewer && levelOf(viewer, p.activity);
  const inv = viewer && !member ? all("SELECT * FROM invitations WHERE plan_id=? AND to_id=? AND status='pending' ORDER BY (from_id=?) DESC, created_at", p.id, viewer.id, p.host_id).map((i) => invitationView(i, viewer)).find(Boolean) : null;
  return {
    ...planCard(p, viewer), cancel_reason: p.cancelled_at && p.cancel_reason && p.cancel_reason !== 'operator' ? (p.cancel_reason as CancelReason) : null,
    role: member ?? (waiting ? 'applicant' : 'guest'), needs: json(p.needs, []), note: p.note,
    /* عکس مسیر تا پایان برنامه دیده می‌شود */
    route_photos: p.ended_at || p.cancelled_at ? [] : all<{ id: string }>("SELECT id FROM media WHERE plan_id=? AND kind='route' AND removed_at IS NULL ORDER BY created_at,rowid", p.id).map((m) => fileUrl(m.id)),
    cost: costOf(p, ids.length, !!member), companion_initials: ids.map((i) => [...(userRow(i)?.first_name ?? '')][0] ?? ''),
    blocked_person_here: !!viewer && ids.some((i) => !!get('SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?', viewer.id, i)),
    my_request: my, can_request: !member && !waiting && !why, cannot_reason: why, level_warning: !member && !!lv && lv < p.level,
    not_taking: openReporters(p.host_id) > 0, report_notice: member === 'companion' && p.starts_at > n && !p.cancelled_at && openReporters(p.host_id) >= 2,
    invitation: inv ?? null,
    private: viewer && member ? privateOf(p, viewer, ids) : null,
    hosting: viewer && member === 'host' ? { requests: pendingForHost(p, viewer), wanted_capacity: p.wanted_capacity, review_note: p.review_note, can_end: !!p.published_at && p.starts_at <= n && !p.ended_at && !p.cancelled_at } : null,
  };
};

/* ---------- نشانی فایل ---------- */
const secret = (() => {
  const f = join(DATA, 'secret');
  try { writeFileSync(f, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 }); } catch (e: any) { if (e.code !== 'EEXIST') throw e; }
  return readFileSync(f, 'utf8').trim();
})();
const sign = (id: string, exp: string) => createHmac('sha256', secret).update(`file:${id}:${exp}`).digest('base64url').slice(0, 32);
/** نشانی امضاشدهٔ کوتاه‌مدت عکس؛ در هر ساعت ثابت می‌ماند و یک تا دو ساعت اعتبار دارد. فقط مسیر است. */
export const fileUrl = (mediaId: string): string => { const exp = String((Math.floor(now() / HOUR) + 2) * HOUR); return `/api/v1/files/${mediaId}?exp=${exp}&sig=${sign(mediaId, exp)}`; };
export const checkFile = (mediaId: string, exp: string, sig: string): boolean => {
  if (!/^\d{1,12}$/.test(exp || '') || +exp <= now()) return false;
  const a = Buffer.from(sign(mediaId, exp)), b = Buffer.from(sig || '');
  return a.length === b.length && timingSafeEqual(a, b);
};
