import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR } from '../../shared/rules.ts';
import { addPlan, ask, fails, hike, ids, input, join_, ok, start, types, type User } from './_server.ts';
const s = await start();
let kaveh: User, elham: User, third: User;
before(async () => { await s.morning(); [kaveh, elham, third] = [await s.user('کاوه', 'm'), await s.user('الهام', 'f'), await s.user('نفر سوم', 'm')]; });
const status = async (u: User, plan: string) => ok(await u.get(`/plans/${plan}`)).my_request?.status;

test('آزمون ۲: درخواست و قبول، جای خالی یکی کم می‌شود و خبر بدون تازه کردن می‌رسد', async () => {
  const p = await addPlan(kaveh, hike(await s.at(3, 9), { capacity: 4 }));
  const last = ok(await kaveh.get('/updates?after=-1')).last, wait = kaveh.get(`/updates?after=${last}&wait=20`), t = Date.now();
  const r = await ask(elham, p); const u = ok(await wait);
  assert.ok(Date.now() - t < 5000); assert.ok(u.items.some((x: any) => x.type === 'request_new' && x.plan_id === p));
  assert.equal(ok(await kaveh.get(`/plans/${p}/requests`)).items[0].first_message, 'سلام، من هم می‌آیم.');
  assert.equal(ok(await s.guest.get(`/plans/${p}`)).left, 4);
  ok(await kaveh.post(`/requests/${r}/accept`)); assert.equal(ok(await s.guest.get(`/plans/${p}`)).left, 3);
  const v = ok(await elham.get(`/plans/${p}`)); assert.equal(v.role, 'companion'); assert.ok(v.private.starts_at && v.private.meet_text); assert.ok((await types(elham)).includes('request_accepted'));
});
test('آزمون ۱۱: درخواست ۳۰ ساعت مانده بعد از ۲۴ ساعت و ۱۰ ساعت مانده بعد از ۷ ساعت باطل می‌شود', async () => {
  await s.morning(); const n = await s.now(), a = await addPlan(kaveh, input(n + 30 * HOUR)), b = await addPlan(third, input(n + 10 * HOUR, { ends_at: n + 11 * HOUR }));
  await ask(elham, a); await ask(elham, b);
  await s.advance(7 * HOUR - 60); assert.equal(await status(elham, b), 'pending'); await s.advance(120); assert.equal(await status(elham, b), 'expired'); assert.equal(await status(elham, a), 'pending');
  await s.advance(17 * HOUR - 180); assert.equal(await status(elham, a), 'pending'); await s.advance(180); assert.equal(await status(elham, a), 'expired');
  assert.ok((await types(elham)).includes('request_expired'));
});
test('آزمون ۱۲: برنامهٔ جمعه ۷ تا ۱۲ جلوی درخواست جمعه ۱۰ تا ۱۴ را می‌گیرد و نامش گفته می‌شود', async () => {
  const [e, k] = [await s.user('مینا', 'f'), await s.user('بهرام', 'm')], f = await s.friday(7);
  const own = await addPlan(e, input(f, { ends_at: f + 5 * HOUR, place_id: 'mellat' })), p = await addPlan(k, input(f + 3 * HOUR, { ends_at: f + 7 * HOUR }));
  const title = ok(await e.get(`/plans/${own}`)).title, x = fails(await e.post(`/plans/${p}/requests`, { text: 'سلام' }), 'overlap'); assert.equal(x.detail.plan_title, title);
  const v = ok(await e.get(`/plans/${p}`)); assert.equal(v.can_request, false); assert.equal(v.cannot_reason.error, 'overlap');
});
test('آزمون ۱۳: آخرین جا فقط به یک نفر می‌رسد', async () => {
  const p = await addPlan(kaveh, input(await s.at(5, 10), { capacity: 1 })), a = await s.user('یکم', 'm'), b = await s.user('دوم', 'm');
  const ra = await ask(a, p), rb = await ask(b, p), out = await Promise.all([kaveh.post(`/requests/${ra}/accept`), kaveh.post(`/requests/${rb}/accept`)]);
  assert.equal(out.filter((x) => x.status === 200).length, 1, out.map((x) => x.text.slice(0, 80)).join(' | '));
  const lost = out[0].status === 200 ? b : a; assert.equal(await status(lost, p), 'full'); assert.ok((await types(lost)).includes('request_full'));
  assert.equal(ok(await kaveh.get(`/plans/${p}`)).companions_count, 1); fails(out.find((x) => x.status !== 200)!, 'full', 'not_pending'); fails(await third.post(`/plans/${p}/requests`, { text: 'سلام' }), 'full');
});
test('آزمون ۱۴: ساعت تازه در صفحهٔ همراه و خود تغییر در گفت‌وگوی گروه است', async () => {
  const st = await s.at(6, 9), p = await addPlan(kaveh, input(st)); await join_(elham, kaveh, p);
  ok(await kaveh.patch(`/plans/${p}`, { starts_at: st + HOUR, ends_at: st + 3 * HOUR })); assert.equal(ok(await elham.get(`/plans/${p}`)).private.starts_at, st + HOUR);
  assert.ok(ok(await elham.get(`/plans/${p}/messages`)).messages.some((m: any) => m.author === null && /۱۰/.test(m.body))); assert.ok((await types(elham)).includes('plan_changed'));
});
test('آزمون ۱۵: بدون سطح یا بدون هیچ جوابی درخواست نمی‌رود و کمبود گفته می‌شود', async () => {
  const p = await addPlan(kaveh, input(await s.at(7, 9)));
  const a = await s.user('بی سطح', 'f', { profile: { levels: {} } }), b = await s.user('بی جواب', 'f', { profile: { answers: [null, null, null] } });
  assert.deepEqual(fails(await a.post(`/plans/${p}/requests`, { text: 'سلام' }), 'profile_incomplete').detail.missing, ['level']);
  assert.deepEqual(fails(await b.post(`/plans/${p}/requests`, { text: 'سلام' }), 'profile_incomplete').detail.missing, ['answers']);
  assert.equal(ok(await a.get(`/plans/${p}`)).cannot_reason.error, 'profile_incomplete'); assert.equal(ok(await kaveh.get(`/plans/${p}/requests`)).items.length, 0);
});
test('آزمون ۱۷ و ۲۳: بعد از رد شدن، همان ساعت آزاد است و همان برنامه بسته', async () => {
  const st = await s.at(8, 9), p = await addPlan(kaveh, input(st)), q = await addPlan(third, input(st, { place_id: 'mellat' })), r = await ask(elham, p);
  fails(await elham.post(`/plans/${q}/requests`, { text: 'سلام' }), 'overlap'); ok(await kaveh.post(`/requests/${r}/reject`));
  assert.equal(await status(elham, p), 'rejected'); assert.ok((await types(elham)).includes('request_rejected')); await ask(elham, q);
  const v = ok(await elham.get(`/plans/${p}`)); assert.equal(v.can_request, false); assert.equal(v.cannot_reason.error, 'refused_before'); fails(await elham.post(`/plans/${p}/requests`, { text: 'دوباره' }), 'refused_before');
});
test('آزمون ۱۸: انصراف یک جا آزاد می‌کند و برگزارکننده خبردار می‌شود', async () => {
  const p = await addPlan(kaveh, input(await s.at(9, 9), { capacity: 2 })); await join_(elham, kaveh, p); assert.equal(ok(await s.guest.get(`/plans/${p}`)).left, 1);
  ok(await elham.post(`/plans/${p}/leave`)); assert.equal(ok(await s.guest.get(`/plans/${p}`)).left, 2); assert.ok((await types(kaveh)).includes('member_left'));
});
test('آزمون ۲۰: پیش از قبول، پیام ششم و پیام شماره‌دار نمی‌رود؛ بعد از قبول ده پیام می‌رود', async () => {
  const p = await addPlan(kaveh, input(await s.at(10, 9))), r = await ask(elham, p, 'پیام اول');
  for (const t of ['شماره‌ام ۰۹۱۲۱۲۳۴۵۶۷ است', 'call 0912 123 4567', '٠٩١٢١٢٣٤٥٦٧']) fails(await elham.post(`/requests/${r}/messages`, { body: t, client_id: 'ph' + t.length }), 'phone_in_text');
  for (let i = 2; i <= 5; i++) ok(await elham.post(`/requests/${r}/messages`, { body: `پیام ${i}`, client_id: 'm' + i }));
  fails(await elham.post(`/requests/${r}/messages`, { body: 'پیام ششم', client_id: 'm6' }), 'message_cap'); ok(await kaveh.post(`/requests/${r}/messages`, { body: 'سلام', client_id: 'k1' }));
  ok(await kaveh.post(`/requests/${r}/accept`)); fails(await elham.post(`/requests/${r}/messages`, { body: 'بعد از قبول', client_id: 'm7' }), 'read_only');
  for (let i = 0; i < 10; i++) ok(await elham.post(`/plans/${p}/messages`, { body: `گروه ${i}`, client_id: 'g' + i }));
  assert.equal(ok(await kaveh.get(`/plans/${p}/messages`)).messages.filter((m: any) => m.author?.id === elham.id).length, 10);
});
test('آزمون ۳۰: درخواست پس‌گرفته جلوی همان ساعت را نمی‌گیرد', async () => {
  const st = await s.at(11, 9), p = await addPlan(kaveh, input(st)), q = await addPlan(third, input(st, { place_id: 'lake' })), r = await ask(elham, p); ok(await elham.post(`/requests/${r}/withdraw`)); await ask(elham, q);
});
test('آزمون ۱۹: یازدهمین درخواست هفته نمی‌رود، زمان آزاد شدن گفته می‌شود و باطل‌شده شمرده نمی‌شود', async () => {
  await s.morning(); const host = await s.user('میزبان', 'm'), a = await s.user('پرکار', 'f'), b = await s.user('صبور', 'f'), plans: string[] = [];
  for (let d = 3; d <= 13; d++) plans.push(await addPlan(host, input(await s.at(d, 10), { capacity: 5 })));
  const first = await s.now(); for (const p of plans.slice(0, 10)) await ask(a, p);
  const x = fails(await a.post(`/plans/${plans[10]}/requests`, { text: 'سلام' }), 'weekly_cap'); assert.ok(Math.abs(x.detail.free_at - (first + 7 * DAY)) < 30, JSON.stringify(x));
  await ask(b, plans[0]); await s.advance(25 * HOUR); for (const p of plans.slice(1)) await ask(b, p);
  assert.equal(ids(await s.guest.get('/plans')).filter((i) => plans.includes(i)).length, 11);
});
