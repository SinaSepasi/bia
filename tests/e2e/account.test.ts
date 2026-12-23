import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { addPlan, ask, fails, hike, input, join_, ok, start, type User } from './_server.ts';
const s = await start(); let kaveh: User, elham: User, op: User;
before(async () => { await s.morning(); [kaveh, elham, op] = [await s.user('کاوه', 'm'), await s.user('الهام', 'f'), await s.user('اپراتور', 'f', { op: true })]; });

test('آزمون ۷: توضیح شماره‌دار با رقم فارسی، عربی یا انگلیسی ثبت نمی‌شود', async () => {
  const st = await s.at(3, 10), p = await addPlan(kaveh, input(st));
  for (const note of ['تماس: ۰۹۱۲۱۲۳۴۵۶۷', 'تماس: 09121234567', 'تماس: ٠٩١٢١٢٣٤٥٦٧', '0912 123 45 67', '۰۹۱۲-۱۲۳-۴۵۶۷', '+989121234567']) { fails(await kaveh.post('/plans', input(st + 86400, { note })), 'phone_in_text'); fails(await kaveh.patch(`/plans/${p}`, { note }), 'phone_in_text'); }
  assert.equal(ok(await kaveh.get(`/plans/${p}`)).note, ''); ok(await kaveh.patch(`/plans/${p}`, { note: 'دو دور کوتاه، ۴ کیلومتر.' }));
});
test('آزمون ۹: پیام تا پنج ثانیه و بدون تازه کردن به گوشی دیگر می‌رسد', async () => {
  const p = await addPlan(kaveh, input(await s.at(5, 10))), r = await ask(elham, p);
  const send = async (from: User, to: User, path: string, body: string) => { const { last } = ok(await to.get('/updates?after=-1')), wait = to.get(`/updates?after=${last}&wait=20`); await new Promise((x) => setTimeout(x, 150)); const t = Date.now(); ok(await from.post(path, { body, client_id: body })); const u = ok(await wait); assert.ok(Date.now() - t < 5000); assert.ok(u.items.some((x: any) => x.type === 'message')); assert.ok(!JSON.stringify(u).includes(body), 'متن پیام نباید در خبر باشد'); assert.ok(ok(await to.get(path)).messages.some((m: any) => m.body === body && !m.mine)); };
  await send(kaveh, elham, `/requests/${r}/messages`, 'سلام خوش آمدی'); await send(elham, kaveh, `/requests/${r}/messages`, 'ممنونم'); ok(await kaveh.post(`/requests/${r}/accept`)); await send(kaveh, elham, `/plans/${p}/messages`, 'به گروه خوش آمدی'); await send(elham, kaveh, `/plans/${p}/messages`, 'ده دقیقه دیر می‌رسم');
});
test('آزمون ۲۵، بخش سرور: پیامی که دو بار فرستاده شود یک بار ثبت می‌شود', async () => {
  const p = await addPlan(kaveh, input(await s.at(6, 10))); await join_(elham, kaveh, p); const m = { body: 'پیام بی‌اینترنت', client_id: 'offline-1' };
  const [a, b] = await Promise.all([elham.post(`/plans/${p}/messages`, m), elham.post(`/plans/${p}/messages`, m)]); assert.equal(ok(a).id, ok(b).id); assert.equal(ok(await elham.post(`/plans/${p}/messages`, m)).id, a.body.id); assert.equal(ok(await kaveh.get(`/plans/${p}/messages`)).messages.filter((x: any) => x.body === m.body).length, 1);
});
test('آزمون ۳۶: کد غلط، گوشی دوم، زیر ۱۸ سال و باطل شدن کد', async () => {
  fails(await s.guest.post('/auth/enter', { code: 'WRONG999' }), 'bad_code'); const u = await s.user('آزمون', 'f'), second = ok(await s.guest.post('/auth/enter', { code: ' ' + u.code.toLowerCase() + ' ' })); assert.equal(second.me.id, u.id); assert.notEqual(second.token, u.t);
  const c = s.code(), signup = (o: object) => s.guest.post('/auth/signup', { code: c, first_name: 'تازه', birth_year: 1374, gender: 'f', accept_terms: true, profile: {}, ...o }); assert.equal(ok(await s.guest.post('/auth/enter', { code: c })).needs_signup, true);
  const year = +new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', timeZone: 'Asia/Tehran' }).format(new Date((await s.now()) * 1000)).match(/\d+/)![0];
  fails(await signup({ birth_year: year - 17 }), 'under_age'); fails(await signup({ accept_terms: false }), 'terms_required'); ok(await signup({ birth_year: year - 18 })); fails(await signup({}), 'bad_code');
  const row = ok(await op.get('/op/queue')).codes.find((x: any) => x.user?.id === u.id); ok(await op.post(`/op/codes/${row.id}/void`)); for (const t of [u.t, second.token]) fails(await s.call('GET', '/me', undefined, t), 'unauthorized'); fails(await s.guest.post('/auth/enter', { code: u.code }), 'bad_code');
});
test('آزمون ۳۷، بخش سرور: پروفایل پیش از ورود در حساب هست', async () => {
  const profile = { levels: { hike: 2 }, answers: [1, null, 2], free_days: [4, 5], places: ['darakeh'], interests: ['عکاسی'], job: 'معلم', neighborhood: 'ونک' }, u = await s.user('پیشین', 'f', { profile }), me = ok(await u.get('/me')); for (const [k, v] of Object.entries(profile)) assert.deepEqual(me[k], v, k);
  const e = ok(await (await s.user('خالی', 'm', { profile: { levels: {}, answers: [null, null, null] } })).get('/me')); assert.deepEqual([e.levels, e.answers, e.free_days, e.interests, e.common], [{}, [null, null, null], [], [], []]);
});
test('آزمون ۴۱: صعود، مسافت، برگشت همان روز و سطح لازم', async () => {
  const st = await s.at(8, 9); fails(await kaveh.post('/plans', hike(st, { ascent_m: null }))); fails(await kaveh.post('/plans', input(st, { activity: 'run', distance_km: null }))); fails(await kaveh.post('/plans', input(st, { ends_at: st + 86400 }))); fails(await kaveh.post('/plans', input(st, { ends_at: st }))); assert.equal(fails(await kaveh.post('/plans', hike(st, { ascent_m: 900 })), 'level_too_low').detail.min_level, 3); fails(await kaveh.post('/plans', input(st, { distance_km: 6 })), 'level_too_low');
  fails(await kaveh.post('/plans', input(st + 6 * 86400))); fails(await kaveh.post('/plans', input((await s.now()) - 60)));
});
test('آزمون ۵۱: سهم هزینه', async () => {
  const cost = async (d: number, shared_cost: number, capacity: number) => { const p = await addPlan(kaveh, input(await s.at(d, 14), { shared_cost, capacity })); return ok(await elham.get(`/plans/${p}`)).cost; };
  assert.deepEqual(await cost(9, 900, 3), { total: 900, now: 450, now_exact: true, full: 225, full_exact: true }); const c = await cost(10, 1000, 2); assert.deepEqual([c.now, c.now_exact, c.full, c.full_exact], [500, true, 333, false]);
});
