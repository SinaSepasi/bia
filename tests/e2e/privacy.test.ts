import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { HOUR, WEEKDAY, dayOf, weekdayOf } from '../../shared/rules.ts';
import { pdate } from '../../shared/format.ts';
import { addPlan, ask, fails, hike, ids, input, join_, ok, start, type User } from './_server.ts';
const s = await start(); before(() => s.morning());
/** هر جوابی که گوشی این آدم می‌تواند از این برنامه و برگزارکننده بگیرد */
const crawl = async (u: Pick<User, 'get' | 'post'>, plan: string, host: string, req?: string) => {
  const out: string[] = [];
  for (const p of ['/plans', `/plans/${plan}`, `/plans/${plan}/similar`, `/plans/${plan}/messages`, `/plans/${plan}/requests`, `/plans/${plan}/ratings`, `/plans/${plan}/media`, `/users/${host}`, '/me/plans', '/me/news', '/updates?after=0', '/me/threads', '/me/companions', '/stories', '/me/reports', '/op/queue', ...(req ? [`/requests/${req}/messages`] : [])]) out.push(p + ' ' + (await u.get(p)).text);
  out.push('/search ' + (await u.post('/search', { text: 'کوه درکه' })).text, '/end ' + (await u.post(`/plans/${plan}/end`)).text, '/patch ' + (await u.post(`/plans/${plan}/time-choice`, { keep: plan })).text);
  return out;
};
test('آزمون ۵: ساعت حرکت، ساعت برگشت و محل قرار به غیرهمراه در هیچ جوابی نمی‌رسد', async () => {
  const kaveh = await s.user('کاوه', 'm'), elham = await s.user('الهام', 'f'), st = (await s.at(4, 9)) + 17 * 60, en = st + 2 * HOUR + 11 * 60, meet = 'کنار دکهٔ زرد نبش کوچهٔ هفتم';
  const p = await addPlan(kaveh, hike(st, { ends_at: en, meet_text: meet }));
  const clean = async (when: string, u: Pick<User, 'get' | 'post'>, r?: string) => { for (const t of await crawl(u, p, kaveh.id, r)) for (const bad of [String(st), String(en), 'دکهٔ زرد', '9:17', '۹:۱۷', '11:28', '۱۱:۲۸', '"meet_text"', '"starts_at"', '"ends_at"']) assert.ok(!t.includes(bad), `${when}: «${bad}» در ${t.slice(0, 60)}`); };
  await clean('مهمان', s.guest); await clean('پیش از درخواست', elham); let r = await ask(elham, p); await clean('منتظر', elham, r);
  ok(await kaveh.post(`/requests/${r}/accept`)); assert.equal(ok(await elham.get(`/plans/${p}`)).private.meet_text, meet, 'همراه باید محل را ببیند');
  ok(await elham.post(`/plans/${p}/leave`)); await clean('بعد از انصراف', elham, r); r = await join_(elham, kaveh, p); ok(await kaveh.del(`/plans/${p}/members/${elham.id}`)); await clean('بعد از کنار گذاشته شدن', elham, r);
});
test('آزمون ۸: برنامهٔ ویژهٔ خانم‌ها برای آقا و مهمان در نقشه، جست‌وجو و لینک مستقیم نیست', async () => {
  const kaveh = await s.user('کاوه', 'm'), elham = await s.user('الهام', 'f'), mina = await s.user('مینا', 'f'), p = await addPlan(elham, input(await s.at(5, 10), { women_only: true }));
  for (const u of [kaveh, s.guest]) { assert.ok(!ids(await u.get('/plans')).includes(p)); fails(await u.get(`/plans/${p}`), 'not_found'); for (const text of ['فقط خانم‌ها پیاده‌روی', 'پیاده‌روی پارک لاله']) assert.ok(!ids(await u.post('/search', { text })).includes(p)); }
  fails(await kaveh.post(`/plans/${p}/requests`, { text: 'سلام' }), 'not_found'); assert.ok(ids(await mina.get('/plans')).includes(p)); assert.ok(ids(await mina.post('/search', { text: 'فقط خانم‌ها' })).includes(p));
  fails(await kaveh.post('/plans', input(await s.at(6, 10), { women_only: true })), 'women_only');
});
test('آزمون ۱۰: متقاضی منتظر گفت‌وگوی گروه را نمی‌گیرد', async () => {
  const kaveh = await s.user('کاوه', 'm'), elham = await s.user('الهام', 'f'), p = await addPlan(kaveh, input(await s.at(5, 10))); ok(await kaveh.post(`/plans/${p}/messages`, { body: 'پیام پنهان گروه', client_id: 'x' })); const r = await ask(elham, p);
  fails(await elham.get(`/plans/${p}/messages`), 'not_found', 'forbidden'); fails(await elham.post(`/plans/${p}/messages`, { body: 'سلام', client_id: 'y' }), 'not_found', 'forbidden');
  for (const t of await crawl(elham, p, kaveh.id, r)) assert.ok(!t.includes('پیام پنهان گروه'), t.slice(0, 60));
});
test('آزمون ۱۶: سن دقیق، سال تولد و محلهٔ برگزارکننده پیش از قبول در هیچ جوابی نیست', async () => {
  const kaveh = await s.user('کاوه', 'm', { birth_year: 1363, profile: { neighborhood: 'محلهٔ آزمونی', job: 'شغل آزمونی' } }), elham = await s.user('الهام', 'f'), p = await addPlan(kaveh, hike(await s.at(5, 10))), r = await ask(elham, p);
  const age = ok(await kaveh.get('/me')).age; assert.ok(age > 40);
  for (const t of await crawl(elham, p, kaveh.id, r)) for (const bad of [/\b1363\b/, new RegExp(`"age":${age}\\b`), /محلهٔ آزمونی/, /شغل آزمونی/]) assert.ok(!bad.test(t), `${bad} در ${t.slice(0, 60)}`);
  assert.match(ok(await elham.get(`/users/${kaveh.id}`)).person.age_range, /تا/); ok(await kaveh.post(`/requests/${r}/accept`)); assert.equal(ok(await elham.get(`/users/${kaveh.id}`)).person.neighborhood, 'محلهٔ آزمونی');
});
test('آزمون ۲۷: بعد از مسدود کردن، هیچ‌کدام دیگری و برنامه‌هایش را نمی‌بیند', async () => {
  const kaveh = await s.user('کاوه', 'm'), elham = await s.user('الهام', 'f'), pk = await addPlan(kaveh, hike(await s.at(5, 9))), pe = await addPlan(elham, hike(await s.at(6, 9))), shared = await addPlan(kaveh, hike(await s.at(7, 9)));
  await join_(elham, kaveh, shared); assert.deepEqual(ok(await elham.get(`/blocks/preview/${kaveh.id}`)).cancelled.map((x: any) => x.id), [shared]); ok(await elham.post('/blocks', { user_id: kaveh.id }));
  for (const [me, other, plan] of [[elham, kaveh, pk], [kaveh, elham, pe], [elham, kaveh, shared]] as const) {
    fails(await me.get(`/users/${other.id}`), 'not_found'); fails(await me.get(`/plans/${plan}`), 'not_found'); assert.ok(!ids(await me.get('/plans')).includes(plan)); assert.ok(!ids(await me.post('/search', { text: 'کوه درکه' })).includes(plan)); fails(await me.post(`/plans/${plan}/requests`, { text: 'سلام' }), 'not_found');
  }
  assert.ok(ids(await s.guest.get('/plans')).includes(pk)); assert.equal(ok(await kaveh.get('/me/blocks')).items.length, 0);
});
test('آزمون ۲۹: جملهٔ «جمعه نه» هیچ برنامهٔ جمعه‌ای ندارد و سکوت‌دوست بالاتر است', async () => {
  const quiet = await s.user('ساکت', 'm', { profile: { answers: [1, 0, 0] } }), chatty = await s.user('پرحرف', 'm', { profile: { answers: [0, 0, 0] } }), elham = await s.user('الهام', 'f', { profile: { answers: [0, 0, 0], free_days: [0, 1, 2, 3, 4, 5, 6] } });
  const fri = await s.friday(7), sat = fri + 24 * HOUR; const f = await addPlan(quiet, hike(fri)), q = await addPlan(quiet, hike(sat + 24 * HOUR)), c = await addPlan(chatty, hike(sat));
  const r = ok(await elham.post('/search', { text: 'یه صبح آروم تو کوه، با یه آدم کم‌حرف، جمعه نه' })), l = r.plans.map((x: any) => x.id);
  assert.deepEqual(r.criteria.not_weekdays, [5]); assert.ok(r.understood && r.exact); assert.ok(!l.includes(f)); assert.ok(r.plans.every((x: any) => new Date(x.day).getUTCDay() !== 5)); assert.ok(l.includes(q) && l.includes(c)); assert.ok(l.indexOf(q) < l.indexOf(c));
  assert.ok(r.plans.find((x: any) => x.id === q).why.includes('سکوت را دوست دارد'));
});
test('آزمون ۵۳: صافی‌ها به ترتیب بخش روز، مکان و روز کنار می‌روند؛ فعالیت و روز ردشده نه', async () => {
  const host = await s.user('میزبان', 'm'), st = await s.at(9, 9), run = await addPlan(host, input(st, { activity: 'run', place_id: 'nahj' })), date = pdate(dayOf(st)), other = pdate(dayOf(st + 86400)), wd = WEEKDAY[weekdayOf(dayOf(st))];
  const search = async (text: string) => ok(await s.guest.post('/search', { text })), full = await search(`دویدن نهج‌البلاغه ${date} صبح`); assert.equal(full.exact, true); assert.deepEqual([full.relaxed, full.plans.map((p: any) => p.id)], [[], [run]]);
  for (const [text, relaxed] of [[`دویدن شب نهج‌البلاغه ${date}`, ['part']], [`دویدن شب پارک لاله ${date}`, ['part', 'place']], [`دویدن شب پارک لاله ${other}`, ['part', 'place', 'day']], [`دویدن پارک لاله ${date}`, ['place']]] as const) { const r = await search(text); assert.deepEqual([r.exact, r.relaxed, r.plans.map((p: any) => p.id)], [false, relaxed, [run]], text); }
  assert.equal((await search(`دویدن، ${wd} نه`)).plans.length, 0); const lost = await search('چه خبر'); assert.deepEqual([lost.understood, lost.used_model], [false, false]); assert.ok(lost.plans.length > 0);
});
