/** ۳۰ جمله‌ای که ابزار ساخت تیم نوشته، نه جملهٔ جمع‌شده از کاربر. اجرا: node --test tests/sentences/*.test.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '../../server/modules/search/parse.ts';
import type { Parsed } from '../../server/modules/search/parse.ts';
const { now, sentences } = JSON.parse(readFileSync(new URL('./sentences.json', import.meta.url), 'utf8')) as { now: string; sentences: any[] };
const NOW = Date.parse(now) / 1000, P = (t: string, who: any[] = []): Parsed => parse(t, NOW, who), set = (x: unknown[]) => [...x].sort().join();

test('جمله‌های ابزار تیم: دست‌کم ۲۷ از ۳۰ جمله، فعالیت و زمان و مکان درست', () => {
  const bad: string[] = [];
  for (const x of sentences) {
    const c = P(x.text).criteria, diff = [
      c.activity !== x.activity && `activity=${c.activity}`, c.day !== x.day && `day=${c.day}`, c.day_to !== (x.day_to ?? null) && `day_to=${c.day_to}`,
      set(c.not_weekdays) !== set(x.not_weekdays ?? []) && `not=${c.not_weekdays}`, set(c.parts) !== set(x.parts) && `parts=${c.parts}`, set(c.place_ids) !== set(x.places) && `places=${c.place_ids}`,
    ].filter(Boolean);
    if (diff.length) bad.push(`«${x.text}»: ${diff.join(' ')}`);
  }
  console.log(`درست: ${sentences.length - bad.length} از ${sentences.length}`); if (bad.length) console.log(bad.join('\n'));
  assert.equal(sentences.length, 30); assert.ok(sentences.length - bad.length >= 27, bad.join('\n'));
});
test('سطح، کم‌حرف، خوش‌صحبت، دو نفره، فقط خانم‌ها و تذکر تاریخ', () => {
  for (const x of sentences) { const c = P(x.text).criteria; assert.deepEqual([c.level, c.quiet, c.talkative, c.two, c.women_only, !!c.date_note], [x.level ?? null, !!x.quiet, !!x.talkative, !!x.two, !!x.women_only, !!x.note], x.text); }
});
test('روز ردشده با هر شکل گفتن', () => {
  for (const t of ['جمعه نه', 'نه جمعه', 'به جز جمعه', 'بجز جمعه‌ها', 'غیر از جمعه', 'جمعه نباشه', 'جمعه‌ها رو نمی‌تونم', 'کوه، جمعه نه', 'پنجشنبه نه جمعه', 'هر روزی جز جمعه', 'جمعه وقت ندارم']) assert.deepEqual(P(t).criteria.not_weekdays, [5], t);
  assert.deepEqual(P('پنجشنبه و جمعه نه').criteria.not_weekdays, [4, 5]); assert.equal(P('جمعه نه، پنجشنبه آره').criteria.day, '2026-12-24');
  assert.deepEqual(P('جمعه ساعت نه').criteria.not_weekdays, []); assert.deepEqual(P('جمعه ساعت نه').criteria.parts, ['morning']); assert.deepEqual(P('ساعت نه جمعه').criteria.not_weekdays, []);
  assert.deepEqual(P('سه‌شنبه نه').criteria.not_weekdays, [2]); assert.deepEqual(P('فردا نه').not_days, ['2026-12-24']);
});
test('کلمه‌ای که کلمهٔ دیگری در خودش دارد', () => {
  const none = (t: string) => { const p = P(t); assert.equal(p.understood, false, `${t} ${JSON.stringify(p)}`); };
  for (const t of ['شکوه این شهر', 'خیابان ولیعصر', 'مملکت ما', 'یه چیز باحال', 'سلام خوبی', 'با خانمم', 'دو نفر']) none(t);
  assert.equal(P('دو ساعت پیاده‌روی').criteria.activity, 'walk'); assert.equal(P('دو روز دیگه کوه').criteria.activity, 'hike'); assert.equal(P('دو روز دیگه کوه').criteria.day, '2026-12-25');
  assert.equal(P('دو نفره بریم کوه').criteria.activity, 'hike'); assert.deepEqual(P('پل طبیعت').acts, []);
});
test('نام فقط از فهرست کسانی که کاربر با آن‌ها رفته', () => {
  const who = [{ id: '1', name: 'نیلوفر', photo: null }, { id: '2', name: 'سحر', photo: null }];
  assert.equal(P('با نیلوفر بریم کوه', who).criteria.companion?.id, '1'); assert.equal(P('با نیلوفر بریم کوه').criteria.companion, null);
  assert.equal(P('سحر بریم کوه', who).criteria.companion, null); assert.deepEqual(P('سحر بریم کوه', who).criteria.parts, ['dawn']); assert.equal(P('با سحر بریم کوه', who).criteria.companion?.id, '2');
});
test('تاریخ دورتر از دو هفته تذکر می‌گیرد و جملهٔ عجیب خطا نمی‌دهد', () => {
  assert.ok(P('۲۰ بهمن کوه').criteria.date_note); for (const t of ['', '،،،', '99:99', '۴۵ دی', 'ساعت', '(((', '1405/10/12', 'ن'.repeat(900)]) P(t);
  assert.equal(P('1405/10/12').criteria.day, '2027-01-02');
});
