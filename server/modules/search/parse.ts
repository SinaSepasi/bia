/** جملهٔ فارسی ← معیارهای جست‌وجو. بدون پایگاه داده و بدون ساعت سیستم، تا آزمودنی بماند. */
import type { Activity, DayPart, Level, PersonMini, SearchCriteria } from '../../../shared/contract.ts';
import { DAY, MAX_DAYS, WEEKDAY, dayOf, hourOf, partOf, weekdayOf } from '../../../shared/rules.ts';
import { PLACES } from '../../../shared/places.ts';
/** acts، days، not_days و not_places در قرارداد نیستند؛ فقط صافی همین سرور آن‌ها را می‌خواند. */
export interface Parsed { criteria: SearchCriteria; understood: boolean; acts: Activity[]; days: string[] | null; not_days: string[]; not_places: string[] }
export const emptyCriteria = (): SearchCriteria => ({ activity: null, day: null, day_to: null, not_weekdays: [], parts: [], place_ids: [], level: null, quiet: false, talkative: false, two: false, women_only: false, companion: null, date_note: null });

const fa = (x: string | number) => String(x).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]);
/** حروف عربی، اعراب، رقم‌ها و نیم‌فاصله یک‌دست می‌شود؛ نشانه‌ها «،» می‌شوند چون در «جمعه نه، پنجشنبه» معنا دارند. */
export const norm = (t: string) => (' ' + t + ' ').replace(/[يىې]/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ی').replace(/[أإ]/g, 'ا')
  .replace(/[\u0610-\u061a\u064b-\u065f\u0670ـ]/g, '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/(\d)[:٫.](\d\d)/g, '$1:$2').replace(/[\u200b-\u200f\u00a0\u2060\ufeff]/g, ' ').replace(/[^\p{L}\p{N}:/ ]|(?<!\d):|:(?!\d)/gu, ' ، ').replace(/(\d)(?=\p{L})/gu, '$1 ').replace(/(\p{L})(?=\d)/gu, '$1 ').replace(/\s+/g, ' ');
/** کلمهٔ کامل: «شکوه» کوه نیست و «ولیعصر» عصر نیست */
const W = (src: string, flags = '') => new RegExp(`(?<= )(?:${src})(?= )`, flags);

const NUM: Record<string, number> = { یک: 1, یه: 1, دو: 2, سه: 3, چهار: 4, چار: 4, پنج: 5, شش: 6, شیش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10, یازده: 11, دوازده: 12, سیزده: 13, چهارده: 14, پانزده: 15, پونزده: 15, شانزده: 16, شونزده: 16, هفده: 17, هیفده: 17, هجده: 18, هیجده: 18, نوزده: 19, بیست: 20, سی: 30 };
const ORD: Record<string, number> = { اول: 1, یکم: 1, دوم: 2, سوم: 3, چهارم: 4, پنجم: 5, ششم: 6, هفتم: 7, هشتم: 8, نهم: 9, دهم: 10, یازدهم: 11, دوازدهم: 12, سیزدهم: 13, چهاردهم: 14, پانزدهم: 15, پونزدهم: 15, شانزدهم: 16, شونزدهم: 16, هفدهم: 17, هجدهم: 18, هیجدهم: 18, نوزدهم: 19, بیستم: 20, 'سی ام': 30, سیم: 30 };
const DATE: Record<string, number> = { ...NUM, ...ORD }; delete DATE['یه'];
for (const [w, n] of Object.entries({ ...NUM, ...ORD })) if (n < 10 && w !== 'یه' && w !== 'اول') { DATE['بیست و ' + w] = 20 + n; if (n === 1) DATE['سی و ' + w] = 31; }
const keys = (o: object) => Object.keys(o).sort((a, b) => b.length - a.length).join('|');
const val = (w: string) => (/^\d/.test(w) ? parseInt(w) : DATE[w] ?? NUM[w]);
const MONTH = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const PF = new Intl.DateTimeFormat('en-u-ca-persian', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
export const jalali = (day: string): [number, number] => { const p = PF.formatToParts(new Date(day + 'T00:00:00Z')); return [+p.find((x) => x.type === 'month')!.value, +p.find((x) => x.type === 'day')!.value]; };
export const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY * 1000).toISOString().slice(0, 10);

/* «نه» پیش از بخش روز یا «و نیم» عدد ۹ است: «جمعه نه صبح» */
const NO = 'نه(?! (?:صبح|شب|ظهر|عصر|بعد|و نیم|و ربع|نفر|روز|کیلومتر))';
const NEG = `(?:${NO}|نباش\\S*|نمی ?(?:خوام|خواهم|خوایم|خواهیم|تونم|توانم|تونیم|توانیم|رسم|شه|شود|ام|ایم|آیم|یام)|نمیشه|نیستم?|وقت ندار\\S*|کار دارم|گرفتارم|مشغولم|سر ?کارم|تعطیل نیستم|حذف)`;
const PRE_SURE = '(?:به ?جز|بجز|جز|(?:به )?غیر(?: از)?|منهای|الا|بدون|به استثنای)', PRE = `(?:(?<! ساعت )نه|${PRE_SURE})`;
/** فهرستی از یک نوع کلمه را که کاربر رد کرده برمی‌دارد و از جمله پاک می‌کند */
function reject(s: string, item: string, onItem: (w: string) => void, before = PRE): string {
  const list = `(?:روز |روزهای |روزای )?(?:${item})(?: (?:و|یا|و نه|،) (?:${item}))*`, each = (l: string) => { for (const m of l.matchAll(W(item, 'g'))) onItem(m[0]); };
  const post = W(`${list}(?: (?:رو|را|که|اصلا|من|دیگه|خیلی|زیاد|هم))* ${NEG}`, 'g'), pre = W(`${before} ${list}`, 'g');
  /* «پنجشنبه نه جمعه» یعنی جمعه رد شده؛ «جمعه نه، پنجشنبه» یعنی جمعه رد شده */
  const amb = W(`(${item})(?: باشه| باشد| ،)* نه (${item})(?! ${NEG})`, 'g');
  s = s.replace(amb, (_, a, b) => { onItem(b); return a; });
  s = s.replace(post, (m) => { each(' ' + m + ' '); return '،'; });
  return s.replace(pre, (m) => { each(' ' + m + ' '); return '،'; });
}

const PART_WORDS: [DayPart[], string][] = [
  [['dawn'], 'صبح (?:خیلی )?زود|زود صبح|کله ?(?:ی )?(?:صبح|سحر)|سپیده ?دم|سپیده|سحر|طلوع|اول صبح|صبح علی الطلوع|پیش از طلوع|قبل از طلوع'],
  [['morning'], '(?:قبل|پیش) ?(?:از )?ظهر'],
  [['evening'], 'بعد ?از ?ظهر(?: ?ها)?|بعد ?ظهر|عصر(?: ?ها|ی|ونه|انه)?|دم غروب|غروب|بعد از کار|بعد کار|بعد از اداره'],
  [['noon'], '(?:سر |وسط )?ظهر(?: ?ها)?'],
  [['night'], '(?:آخر |اخر )?شب(?: ?ها|ا|ی|انه|ونه)?'],
  [['dawn', 'morning'], 'صبح(?: ?ها|ا|ی|گاهی)?'],
];
const PARTS_ALL: DayPart[] = ['dawn', 'morning', 'noon', 'evening', 'night'], PART_END: Record<DayPart, number> = { dawn: 8, morning: 11, noon: 15, evening: 19, night: 24 };
const EXTRA: Record<string, string[]> = { darband: ['شیرپلا', 'پسقلعه'], tochal: ['بام تهرون', 'تلکابین'], taleghani: ['پل طبیعت'], nahj: ['نهج البلاغ', 'نهجالبلاغه'], lake: ['دریاچه خلیج فارس'], laleh: ['پارک لالع'] };
const PLACE_BY = new Map(PLACES.flatMap((p) => [...p.aliases, p.name, ...(EXTRA[p.id] ?? [])].map((a) => [norm(a).trim(), p.id] as const)));
const PLACE_RE = `(?<! (?:پشت|با) )(?:${[...PLACE_BY.keys()].sort((a, b) => b.length - a.length).join('|')})`;
const ACTS: [Activity, string][] = [
  ['hike', 'کوه(?: ?(?:نوردی?|پیمایی|پیما|روی|ستان|پایه|ها|های|ای|ی|و|م))?|قله(?: ای)?|صعود|ارتفاعات|طبیعت(?: ?گردی)?'],
  ['run', 'بدو(?:م|یم|ییم|ین|ه|یه|ن|ی)?|بدو ییم|می ?دو(?:م|یم|ییم)|دوی?یدن|دویدنی?|جاگینگ|رانینگ|دوندگی|دوی|دو و میدانی|(?<! ساعت )دو(?= (?:سبک|آروم|آرام|آهسته|تند|صبح|عصر|شب|شبانه|غروب|استقامت|استقامتی|با|تو|توی|در|پارک|یا|و پیاده|برم|بریم|برای|،) )|(?<= (?:برای|واسه|پایه|پایه ی|اهل|تمرین|یه|یک|هم) )دو(?! (?:نفر|نفره|نفری|تا|تایی|سه|ساعت|ساعته|روز|هفته|کیلومتر|همراه|دور|شنبه))'],
  ['walk', 'پیاده(?: ?(?:روی|رو|بریم|برم|گردی))?|(?<! هم )قدم(?: ?(?:زدن|بزنیم|بزنم|زنی))?|راه (?:رفتن|بریم|برم|برویم|بروم|می ?ریم|می ?رم|میریم|میرم)|گشت شهری|شهر ?گردی'],
];
const LEVELS: [Level, string][] = [
  [3, 'سنگین|سخت|حرفه ?ای|چالشی|نفس ?گیر|پر ?چالش'],
  [2, 'متوسط|معمولی'],
  [1, 'سبک|آسون|آسان|اسون|راحت|مبتدی|تازه ?کار\\S*|ساده|بدون سختی|کوتاه'],
];

/** companions: کسانی که کاربر با آن‌ها به برنامه‌ای رفته است */
export function parse(text: string, nowSec: number, companions: PersonMini[] = []): Parsed {
  const c = emptyCriteria(), today = dayOf(nowSec), hour = hourOf(nowSec), twd = weekdayOf(today);
  const out: Parsed = { criteria: c, understood: false, acts: [], days: null, not_days: [], not_places: [] };
  let s = norm(text.slice(0, 400));
  const take = (src: string, fn?: (m: RegExpExecArray) => void) => { const m = W(src).exec(s); if (!m) return false; fn?.(m); s = s.slice(0, m.index) + '،' + s.slice(m.index + m[0].length); return true; };

  // نام آدم آشنا؛ نامی که خودش کلمهٔ جست‌وجوست («سحر»، «لاله») فقط بعد از «با» نام حساب می‌شود
  for (const p of [...companions].sort((a, b) => b.name.length - a.name.length)) {
    const n = norm(p.name).trim(); if (!n) continue;
    const plain = W(['سحر', 'لاله', 'امید', 'مهر', 'آذر', 'ساده', 'طلوع', 'دریا'].includes(n) ? `(?<= (?:با|برنامه|برنامه ی|برنامه های) )${n}` : n);
    if (plain.test(s)) { c.companion = p; s = s.replace(plain, '،'); break; }
  }

  // روزهای هفته به نشانهٔ یک‌کلمه‌ای تبدیل می‌شوند تا «سه‌شنبه» با «شنبه» قاطی نشود
  const WD: Record<string, number> = { یک: 0, دو: 1, سه: 2, چهار: 3, چار: 3, چا: 3, پنج: 4, پن: 4, پنش: 4 };
  s = s.replace(W('(?:(یک|دو|سه|چهار|چار|چا|پنج|پن|پنش) ?)?شنبه(?: ?(?:ها|های|ای|ی|شب)(?= ))?|جمعه(?: ?(?:ها|های|ای|ی|شب)(?= ))?', 'g'), (m, a) => `W${/^جمعه/.test(m) ? 5 : a ? WD[a] : 6}${/شب$/.test(m) ? ' شب' : ''}`)
    .replace(W('(?:آخر|اخر|پایان) ?(?:ای |ین )?(?:این )?هفته(?: ?(?:ها|ای|ی))?|تعطیلات(?: آخر هفته)?|ویکند', 'g'), 'WE').replace(W('پس ?فردا', 'g'), 'R2').replace(W('فردا', 'g'), 'R1').replace(W('امروز', 'g'), 'R0').replace(W('امشب', 'g'), 'R0 شب').replace(W('(?:خیابان|خیابون|میدان|میدون|چهارراه|چهار راه|بلوار|سمت) ولی ?عصر', 'g'), '،');
  const nw = new Set<number>();
  s = reject(s, 'W\\d|WE|R\\d', (w) => { if (w === 'WE') { nw.add(4); nw.add(5); } else if (w[0] === 'R') out.not_days.push(addDays(today, +w[1])); else nw.add(+w[1]); });
  s = reject(s, PLACE_RE, (w) => { out.not_places.push(PLACE_BY.get(w)!); });
  c.not_weekdays = [...nw].sort();

  // بخش روز و ساعت
  const parts = new Set<DayPart>(), noParts = new Set<DayPart>(), PW = PART_WORDS.map((x) => x[1]).join('|');
  const partOfWord = (w: string) => PART_WORDS.find(([, src]) => new RegExp(`^(?:${src})$`).test(w))?.[0] ?? [];
  s = reject(s, PW, (w) => partOfWord(w).forEach((p) => noParts.add(p)), PRE_SURE); // «نه صبح» ساعت ۹ است
  const clock = `(\\d{1,2}|${keys(Object.fromEntries(Object.entries(NUM).filter(([w, n]) => n <= 12 && w !== 'یه')))})(?::(\\d\\d))?( و نیم| و ربع)?`;
  let h: number | null = null;
  const setHour = (m: RegExpExecArray) => {
    let x = val(m[1]) + (m[2] ? +m[2] / 60 : m[3] ? (m[3].includes('نیم') ? 0.5 : 0.25) : 0); if (x > 24) return;
    const pm = W('عصر|شب|غروب|بعد ?از ?ظهر|بعد ?(?:از )?کار').test(s), am = W('صبح|صبح زود|سحر|طلوع').test(s), hike = W(ACTS[0][1]).test(s);
    if (x < 12 && !am && (pm || x < 5 || (x < 7 && !hike) || (x < 6 && W('ظهر').test(s)))) x += 12;
    h = x % 24;
  };
  const withPart = `(?!یک (?!ظهر|بعد))${clock}(?= (?:صبح|عصر|شب|ظهر|غروب|بعد ?از ?ظهر))`, hm = W(`ساعت(?: های| ی)? (?:حدود |حدودای )?${clock}(?! ?(?:نفر|کیلومتر))`).exec(s) ?? W(withPart).exec(s) ?? W('(\\d{1,2}):(\\d\\d)').exec(s);
  /* «دو صبح» یعنی دویدن در صبح، نه ساعت ۲ بامداد */
  if (hm && !(/^دو$/.test(hm[1]) && !/^ساعت/.test(hm[0]) && !/^ (?:بعد|ظهر)/.test(s.slice(hm.index + hm[0].length)))) { setHour(hm); s = s.slice(0, hm.index) + '،' + s.slice(hm.index + hm[0].length); }
  for (const [ps, src] of PART_WORDS) while (take(src)) ps.forEach((p) => parts.add(p));
  if (h != null) { parts.clear(); parts.add(partOf(h)); }
  if (!parts.size && noParts.size) PARTS_ALL.forEach((p) => parts.add(p));
  c.parts = PARTS_ALL.filter((p) => parts.has(p) && !(noParts.has(p) && h == null));
  const refEnd = c.parts.length ? Math.max(...c.parts.map((p) => PART_END[p])) : 22;

  // تاریخ
  const nextWd = (wd: number) => { const d = (wd - twd + 7) % 7; return d === 0 && hour >= refEnd ? 7 : d; }, toSat = (6 - twd + 7) % 7 || 7;
  let offs: number[] = []; const wds: number[] = [];
  const dateRe = `(\\d{1,2}|${keys(DATE)})(?: (?:م|ام|ام ِ))? (${MONTH.join('|')})(?: ماه)?`;
  let date: number | null = null;
  const findDate = (d: number, m: number) => { for (let i = 0; i < 366; i++) { const [mm, dd] = jalali(addDays(today, i)); if (mm === m && dd === d) return i; } return null; };
  if (!take(dateRe, (m) => { date = findDate(val(m[1]), MONTH.indexOf(m[2]) + 1); })) take('(?:1[34]\\d\\d/)?(\\d{1,2})/(\\d{1,2})', (m) => { date = findDate(+m[2], +m[1]); });
  for (const m of s.matchAll(W('W(\\d)', 'g'))) wds.push(+m[1]);
  const weekend = W('WE').test(s);
  if (date != null) {
    offs = [date]; const d = addDays(today, date), [mm, dd] = jalali(d), label = `${fa(dd)} ${MONTH[mm - 1]}`;
    if (wds.length && !wds.includes(weekdayOf(d))) c.date_note = `${label} ${WEEKDAY[weekdayOf(d)]} است، نه ${WEEKDAY[wds[0]]}.`;
  } else {
    const weeks = `(?:(${keys(NUM)}|\\d{1,2}) )?هفته(?: ?ی)? (?:ی )?(?:بعدی?|آینده|دیگه|دیگر|اینده)`;
    let wk = 0; take(weeks, (m) => { wk = m[1] ? val(m[1]) : 1; }); if (weekend && W('WE (?:بعدی?|آینده|اینده|دیگه|دیگر)').test(s)) wk = 1;
    const nextOne = W('W\\d(?: ی)? بعدی?').test(s);
    if (wk) { const base = toSat + 7 * (wk - 1); offs = wds.length ? wds.map((w) => base + ((w + 1) % 7)) : weekend ? [base + 5, base + 6] : Array.from({ length: 7 }, (_, i) => base + i); }
    else if (wds.length) offs = wds.map((w) => nextWd(w) + (nextOne ? 7 : 0));
    else if (weekend) offs = twd === 5 ? [0] : [(4 - twd + 7) % 7, (5 - twd + 7) % 7];
    else if (W('R\\d').test(s)) for (const m of s.matchAll(W('R(\\d)', 'g'))) offs.push(+m[1]);
    else if (!take(`(\\d{1,2}|${keys(NUM)}) روز (?:دیگه|دیگر|بعد|آینده)`, (m) => { offs = [val(m[1])]; })) {
      if (take('(?:این|همین) هفته')) offs = Array.from({ length: toSat }, (_, i) => i);
      else if (take('(?:وسط|طول|وسطای) هفته')) offs = [0, 1, 2, 3, 4, 5, 6].filter((i) => ![4, 5].includes((twd + i) % 7));
    }
  }
  offs = [...new Set(offs)].filter((i) => !nw.has((twd + i) % 7)).sort((a, b) => a - b);
  if (offs.length) {
    out.days = offs.map((i) => addDays(today, i)); c.day = out.days[0]; c.day_to = out.days.length > 1 ? out.days.at(-1)! : null;
    if (offs[0] >= MAX_DAYS && !c.date_note) { const [mm, dd] = jalali(c.day); c.date_note = `${fa(dd)} ${MONTH[mm - 1]} دورتر از دو هفتهٔ پیش روست و هنوز برنامه‌ای برای آن ثبت نمی‌شود.`; }
  }

  // جا، پیش از فعالیت؛ «پل طبیعت» طبیعت نیست
  while (take(PLACE_RE, (m) => { const id = PLACE_BY.get(m[0])!; if (!c.place_ids.includes(id) && !out.not_places.includes(id)) c.place_ids.push(id); }));
  if (!c.place_ids.length) for (const [r, w] of [['n', 'شمال'], ['w', 'غرب'], ['c', 'مرکز']]) if (W(`${w}(?: (?:تهران|تهرون|شهر))?`).test(s)) { c.place_ids = PLACES.filter((p) => p.region === r && !out.not_places.includes(p.id)).map((p) => p.id); break; }

  // آدم: منفی‌ها پیش از مثبت‌ها
  if (take('کم ?(?:حرف|صحبت) (?:نباش\\S*|نه)')) c.talkative = true;
  if (take('(?:خیلی )?پر ?حرف (?:نباش\\S*|نه)|(?:زیاد |خیلی |کمتر )?حرف ?نزن\\S*|(?:زیاد |خیلی )?حرف نمی ?زن\\S*|کم ?حرف(?: ?(?:ی|تر|ها))?|کم ?صحبت|بی ?حرف|سکوت|(?:تو |در )?ساکت|درون ?گرا')) c.quiet = true;
  if (take('خوش ?صحبت|پر ?حرف|اهل (?:گفت ?و ?گو|حرف|صحبت|گپ|معاشرت)|گپ(?: ?(?:بزنیم|زدن|و گفت))?|حرف بزنیم|صحبت کنیم|هم ?صحبت|معاشرتی|خوش ?مشرب|گفت ?و ?گو|گفتگو')) c.talkative = true;
  if (c.quiet) c.talkative = false;
  if (take('(?:دو|2) ?نفر ?(?:ه|ی)|دونفر(?:ه|ی)|(?:دو|2) ?تایی|دوتایی')) c.two = true;
  if (take('(?:فقط|مخصوص|ویژه|ویژه ی|مختص|همه|جمع) (?:خانم|خانوم|زن|دختر|بانو)(?: ?(?:ها|های|ا|ان|ه|ی))?(?: باشن| باشیم)?|(?:خانم|خانوم|زن|دختر) ?(?:ها|ا|ان)|(?:خانم|خانوم) (?:باشن|باشند)|بانوان|زنانه|زنونه|دخترانه|دخترونه')) c.women_only = true;

  // فعالیت
  const no = new Set<Activity>(), actOf = (w: string) => ACTS.find(([, src]) => new RegExp(`^(?:${src})$`).test(w) || new RegExp(src).exec(w)?.[0] === w)?.[0];
  s = reject(s, ACTS.map(([, x]) => x).join('|'), (w) => { const a = actOf(w); if (a) no.add(a); });
  const found = ACTS.filter(([a, src]) => !no.has(a) && W(src).test(s)).map(([a]) => a), either = / یا /.test(s);
  out.acts = found.length > 1 && !either ? [found[0]] : found;
  if (!out.acts.length && no.size) out.acts = ACTS.map(([a]) => a).filter((a) => !no.has(a));
  c.activity = out.acts.length === 1 ? out.acts[0] : null;

  // سطح
  let soft: Level | null = null;
  s = reject(s.replace(W('خیلی|زیاد|چندان|زیادی', 'g'), ' ').replace(/ +/g, ' '), LEVELS[0][1], () => { soft = 2; });
  for (const [l, src] of LEVELS) if (c.level == null && W(src).test(s)) c.level = l;
  c.level ??= soft;

  out.understood = !!(out.acts.length || c.day || nw.size || out.not_days.length || c.parts.length || c.place_ids.length || out.not_places.length || c.level || c.quiet || c.talkative || c.two || c.women_only || c.companion);
  return out;
}
