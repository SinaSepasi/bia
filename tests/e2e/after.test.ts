import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR } from '../../shared/rules.ts';
import { addPlan, fails, ids, input, join_, ok, start, types, type User } from './_server.ts';
const s = await start(); let kaveh: User, elham: User, op: User;
before(async () => { await s.morning(); [kaveh, elham, op] = [await s.user('کاوه', 'm'), await s.user('الهام', 'f'), await s.user('اپراتور', 'f', { op: true })]; });
const rate = (u: User, plan: string, who: User, stars: number, text = '') => u.post(`/plans/${plan}/ratings`, { user_id: who.id, stars, text });
const seen = async (u: User) => { const p = ok(await s.guest.get(`/users/${u.id}`)).person; return [p.rating, p.rating_count, p.comments.length]; };
/** برنامه‌ای که دو ساعت دیگر شروع و تمام شده است */
const done = async (host: User, guest: User) => { await s.morning(); const n = await s.now(), p = await addPlan(host, input(n + 4 * HOUR)); await join_(guest, host, p); await s.advance(5 * HOUR); ok(await host.post(`/plans/${p}/end`)); return p; };

test('آزمون ۳: امتیاز یک‌طرفه پنهان است؛ با امتیاز دوم یا بعد از سه روز دیده می‌شود', async () => {
  const a = await s.user('میزبان', 'm'), b = await s.user('همراه', 'f'), p = await done(a, b);
  ok(await rate(b, p, a, 5, 'مسیر خوبی بود')); assert.deepEqual(await seen(a), [null, 0, 0]); assert.ok(!(await a.get(`/plans/${p}/ratings`)).text.includes('مسیر خوبی بود')); assert.ok(!(await a.get('/me')).text.includes('مسیر خوبی بود'));
  ok(await rate(a, p, b, 4)); assert.deepEqual(await seen(a), [5, 1, 1]); assert.deepEqual(await seen(b), [4, 1, 0]);
  const q = await done(a, b); ok(await rate(b, q, a, 1, 'دیر آمد')); assert.deepEqual(await seen(a), [5, 1, 1]); await s.advance(3 * DAY + 60); assert.deepEqual(await seen(a), [3, 2, 2]);
});
test('آزمون ۴: بدون برنامهٔ مشترک، افزودن به همراه‌ها ممکن نیست', async () => {
  const x = await s.user('غریبه', 'm'); assert.equal(ok(await x.get(`/users/${elham.id}`)).companion, 'none'); fails(await x.put(`/me/companions/${elham.id}`), 'never_met'); assert.equal(ok(await x.get('/me/companions')).items.length, 0);
  const p = await addPlan(elham, input(await s.at(3, 10))); await join_(x, elham, p); fails(await x.put(`/me/companions/${elham.id}`), 'never_met'); ok(await x.post(`/plans/${p}/leave`));
});
test('آزمون ۲۲: برنامه با ظرفیت ۱۱ تا تأیید اپراتور روی نقشه نیست', async () => {
  const p = await addPlan(kaveh, input(await s.at(6, 10), { capacity: 11 })); assert.ok(!ids(await s.guest.get('/plans')).includes(p)); fails(await elham.get(`/plans/${p}`), 'not_found'); fails(await elham.post(`/op/plans/${p}/approve`), 'not_found');
  ok(await op.post(`/op/plans/${p}/approve`)); assert.ok(ids(await s.guest.get('/plans')).includes(p)); assert.ok((await types(kaveh)).includes('event_approved'));
});
test('آزمون ۲۸: گزارش مزاحمت جلوی برنامهٔ تازه را می‌گیرد و رد شدنش آزاد می‌کند', async () => {
  const k = await s.user('متهم', 'm'), p = await addPlan(k, input(await s.at(4, 10))); await join_(elham, k, p); ok(await elham.post('/reports', { user_id: k.id, plan_id: p, reason: 'harassment', body: '' }));
  const next = input(await s.at(5, 10)); const e = await k.post('/plans', next); fails(e, 'not_allowed_now'); assert.ok(!/گزارش|report/.test(e.text)); assert.equal(ok(await elham.get('/me/reports')).items[0].status, 'open');
  const r = ok(await op.get('/op/queue')).reports.find((x: any) => x.about.id === k.id); ok(await op.post(`/op/reports/${r.id}/resolve`, { action: 'dismiss' })); await addPlan(k, next); assert.equal(ok(await elham.get('/me/reports')).items[0].status, 'dismissed');
});
test('آزمون ۳۱: پیش از ساعت حرکت «تمام شد» ممکن نیست', async () => {
  const p = await addPlan(kaveh, input(await s.at(3, 10))); fails(await kaveh.post(`/plans/${p}/end`), 'not_now'); assert.equal(ok(await kaveh.get(`/plans/${p}`)).hosting.can_end, false); ok(await kaveh.post(`/plans/${p}/cancel`, { reason: 'weather' }));
});
test('آزمون ۳۲: رویداد ۴۷ ساعت پیش از حرکت ثبت نمی‌شود و ۴۹ ساعت پیش می‌شود', async () => {
  await s.morning(); const n = await s.now(), h = await s.user('رویدادگذار', 'm'); fails(await h.post('/plans', input(n + 47 * HOUR, { capacity: 20 })), 'event_too_soon');
  const p = await addPlan(h, input(n + 49 * HOUR, { capacity: 20 })), q = ok(await op.get('/op/queue')).events.find((x: any) => x.plan.id === p); assert.equal(q.wanted, 20); assert.equal(ok(await h.get(`/plans/${p}`)).state, 'waiting_review');
});
test('آزمون ۳۳: برای برنامهٔ لغوشده امتیاز باز نمی‌شود', async () => {
  const h = await s.user('لغوکننده', 'm'), g = await s.user('همراه', 'f'); await s.morning(); const p = await addPlan(h, input((await s.now()) + 5 * HOUR)); await join_(g, h, p); fails(await h.post(`/plans/${p}/cancel`, {})); ok(await h.post(`/plans/${p}/cancel`, { reason: 'weather' })); assert.ok((await types(g)).includes('plan_cancelled'));
  await s.advance(2 * DAY); for (const u of [h, g]) { fails(await u.get(`/plans/${p}/ratings`)); assert.ok(!ok(await u.get(`/plans/${p}`)).private?.can_rate); assert.ok(!(await types(u)).includes('rating_open')); } fails(await rate(g, p, h, 5));
});
test('آزمون ۳۴: امتیاز با ساعت برگشت باز نمی‌شود؛ با «تمام شد» یا ۲۴ ساعت بعد باز می‌شود', async () => {
  const [h1, h2, g] = [await s.user('اول', 'm'), await s.user('دومی', 'm'), await s.user('همراه', 'f')]; await s.morning(); const n = await s.now(), p = await addPlan(h1, input(n + 4 * HOUR)), q = await addPlan(h2, input(n + 7 * HOUR)); await join_(g, h1, p); await join_(g, h2, q);
  await s.advance(9 * HOUR + 60); for (const x of [p, q]) { fails(await g.get(`/plans/${x}/ratings`), 'not_now'); assert.equal(ok(await g.get(`/plans/${x}`)).private.can_rate, false); } assert.ok((await types(h2)).includes('plan_end_reminder'));
  ok(await h1.post(`/plans/${p}/end`)); ok(await rate(g, p, h1, 5)); await s.advance(24 * HOUR - 180); fails(await g.get(`/plans/${q}/ratings`), 'not_now'); await s.advance(180); ok(await rate(g, q, h2, 4)); assert.equal(ok(await g.get(`/plans/${q}`)).state, 'ended');
});
test('آزمون ۳۵: چهار روز بعد از پایان امتیاز ثبت نمی‌شود', async () => {
  const a = await s.user('میزبان', 'm'), b = await s.user('همراه', 'f'), p = await done(a, b); await s.advance(4 * DAY); fails(await rate(b, p, a, 5), 'not_now'); assert.equal(ok(await b.get(`/plans/${p}`)).private.can_rate, false); assert.deepEqual(await seen(a), [null, 0, 0]);
});
test('آزمون ۲۴: خبر پاک شدن ۲۷ روز بعد می‌رسد و ۳۱ روز بعد گفت‌وگوی گروه نیست', async () => {
  const a = await s.user('میزبان', 'm'), b = await s.user('همراه', 'f'), p = await done(a, b); ok(await b.post(`/plans/${p}/messages`, { body: 'ممنون از همه', client_id: 'end' })); await s.advance(27 * DAY + 60); assert.ok((await types(b)).includes('chat_purge_notice')); ok(await b.get(`/plans/${p}/messages`));
  await s.advance(4 * DAY); fails(await b.get(`/plans/${p}/messages`)); assert.equal(s.db.prepare('SELECT count(*) n FROM messages WHERE plan_id=?').get(p)!.n, 0);
});
