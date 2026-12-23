/**
 * پایگاه نمایشی: آدم‌ها، برنامه‌ها، امتیازها و نظرها همه ساختگی‌اند.
 * اجرا: node server/seed.ts        (فقط روی پایگاه خالی)
 *       node server/seed.ts --reset (همهٔ داده‌های قبلی پاک می‌شود)
 * کدهای ثابت با BIA_DEMO_KAVEH، BIA_DEMO_ELHAM و BIA_DEMO_OPERATOR عوض می‌شوند. کدهای پیش‌فرض در همین فایل‌اند و برای سروری که با لینک باز است نباید به کار بروند.
 */
import { createHash } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DATA, all, db, get, newId, run, tx } from './core/db.ts';
import { now } from './core/clock.ts';
import { normCode } from './modules/auth.ts';
import { saveImage } from './modules/media.ts';
import { DAY, HEADLAMP, HOUR, TERMS_VERSION, atTehran, dayOf, inDark, lvMin, risky, telIn, weekdayOf } from '../shared/rules.ts';
import type { Activity, Answers, Gender, Level } from '../shared/contract.ts';

if (get('SELECT 1 FROM users LIMIT 1')) {
  if (!process.argv.includes('--reset')) { console.error('پایگاه خالی نیست و چیزی عوض نشد. برای پاک کردن همه‌چیز و ساختن دوباره: node server/seed.ts --reset'); process.exit(1); }
  const files = all<{ file: string }>('SELECT file FROM media');
  db.exec('PRAGMA foreign_keys=OFF');
  tx(() => { for (const { name } of all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")) db.exec(`DELETE FROM "${name}"`); });
  db.exec('PRAGMA foreign_keys=ON');
  for (const { file } of files) rmSync(join(DATA, 'media', file), { force: true });
}

const T = now(), today = dayOf(T), IMG = join(import.meta.dirname, 'photos');
const persianYear = parseInt(new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', timeZone: 'Asia/Tehran' }).format(new Date(T * 1000)), 10);
interface Who { n: string; a: number; g: Gender; job: string | null; ar: string | null; lv: Partial<Record<Activity, Level>>; fd: number[]; pl: string[]; q: Answers; i: string[]; img?: string }
const PEOPLE: Record<string, Who> = {
  kaveh: { n: 'کاوه', a: 36, g: 'm', job: 'مهندس عمران', ar: 'نیاوران', lv: { hike: 3, walk: 2 }, fd: [4, 5], pl: ['darakeh', 'kolakchal', 'darband'], q: [1, 0, 0], i: ['عکاسی', 'پرنده‌نگری', 'آشپزی'], img: 'p-kaveh' },
  elham: { n: 'الهام', a: 31, g: 'f', job: 'طراح گرافیک', ar: 'یوسف‌آباد', lv: { hike: 2, walk: 2, run: 1 }, fd: [4, 6], pl: ['darakeh', 'mellat', 'laleh'], q: [1, 1, 0], i: ['عکاسی', 'کتاب', 'گیاه‌شناسی'], img: 'p-niloofar' },
  niloofar: { n: 'نیلوفر', a: 28, g: 'f', job: 'معلم', ar: 'تجریش', lv: { hike: 2, walk: 2, run: 1 }, fd: [4, 5], pl: ['darband', 'mellat', 'tochal'], q: [0, 1, 0], i: ['عکاسی', 'کتاب', 'پرنده‌نگری'], img: 'p-yasaman' },
  bardia: { n: 'بردیا', a: 24, g: 'm', job: 'دانشجوی معماری', ar: 'دزاشیب', lv: { hike: 1, walk: 1 }, fd: [5, 6], pl: ['darband', 'tochal'], q: [0, 1, 1], i: ['تاریخ تهران', 'عکاسی'], img: 'p-bardia' },
  farzad: { n: 'فرزاد', a: 45, g: 'm', job: 'داروساز', ar: 'سعادت‌آباد', lv: { hike: 3, walk: 2 }, fd: [4, 5], pl: ['farahzad', 'darband', 'tochal'], q: [0, 0, 0], i: ['گیاه‌شناسی', 'آشپزی'], img: 'p-farzad' },
  leila: { n: 'لیلا', a: 38, g: 'f', job: 'ویراستار', ar: 'پونک', lv: { hike: 1, walk: 2 }, fd: [0, 4, 5], pl: ['pardisan', 'nahj'], q: [1, 1, 1], i: ['کتاب', 'گیاه‌شناسی'], img: 'p-leila' },
  yasaman: { n: 'یاسمن', a: 27, g: 'f', job: 'پرستار', ar: 'امیرآباد', lv: { run: 2, walk: 1 }, fd: [1, 3, 6], pl: ['laleh', 'taleghani'], q: [2, 0, 2], i: ['موسیقی', 'زبان انگلیسی'] },
  mahin: { n: 'مهین', a: 45, g: 'f', job: 'مربی ورزش', ar: 'گیشا', lv: { walk: 3, hike: 2, run: 2 }, fd: [4, 6], pl: ['lake', 'laleh', 'mellat'], q: [0, 0, 0], i: ['موسیقی', 'آشپزی'], img: 'p-mahin' },
  omid: { n: 'امید', a: 33, g: 'm', job: 'برنامه‌نویس', ar: 'ونک', lv: { run: 2, walk: 2, hike: 1 }, fd: [0, 1, 5], pl: ['mellat', 'taleghani'], q: [2, 0, 0], i: ['زبان انگلیسی', 'موسیقی', 'کتاب'], img: 'p-omid' },
  sara: { n: 'سارا', a: 35, g: 'f', job: 'حسابدار', ar: 'صادقیه', lv: { walk: 2, run: 1 }, fd: [4, 5, 6], pl: ['chitgar', 'lake', 'nahj'], q: [0, 1, 1], i: ['آشپزی', 'موسیقی'] },
  arash: { n: 'آرش', a: 41, g: 'm', job: 'عکاس', ar: 'ولنجک', lv: { hike: 2, walk: 2 }, fd: [2, 4, 5], pl: ['tochal', 'darakeh'], q: [1, 1, 0], i: ['عکاسی', 'پرنده‌نگری', 'تاریخ تهران'] },
  maryam: { n: 'مریم', a: 30, g: 'f', job: 'داروساز', ar: 'شهرک غرب', lv: { hike: 2, walk: 2, run: 2 }, fd: [2, 5], pl: ['pardisan', 'farahzad'], q: [0, 2, 0], i: ['زبان انگلیسی', 'کتاب'] },
  hamed: { n: 'حامد', a: 26, g: 'm', job: 'کارشناس فروش', ar: 'اکباتان', lv: { run: 3, walk: 2 }, fd: [1, 3, 5], pl: ['chitgar', 'lake'], q: [2, 2, 0], i: ['موسیقی'] },
  negar: { n: 'نگار', a: 25, g: 'f', job: null, ar: 'جنت‌آباد', lv: { walk: 1, hike: 1 }, fd: [0, 2, 6], pl: ['nahj', 'laleh'], q: [1, 1, 1], i: ['گیاه‌شناسی', 'کتاب', 'عکاسی'] },
};
const id: Record<string, string> = {};
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const START = T - 60 * DAY;
function addUser(key: string, w: Who, op = 0) {
  id[key] = newId();
  run('INSERT INTO users(id,first_name,birth_year,gender,job,neighborhood,levels,free_days,places,answers,interests,terms_version,terms_at,is_operator,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id[key], w.n, persianYear - w.a, w.g, w.job, w.ar, JSON.stringify(w.lv), JSON.stringify(w.fd), JSON.stringify(w.pl), JSON.stringify(w.q), JSON.stringify(w.i), TERMS_VERSION, START, op, START);
}
const CODES = [['kaveh', process.env.BIA_DEMO_KAVEH || 'KAVEH01X'], ['elham', process.env.BIA_DEMO_ELHAM || 'ELHAM01X'], ['operator', process.env.BIA_DEMO_OPERATOR || 'OPERAT0R']];

/* ---------- برنامه‌ها ---------- */
interface P { by: string; act: Activity; place: string; h: number; dur: number; lv: Level; up?: number; km?: number; cap: number; in?: string[]; cost?: number; women?: 1; auto?: 1; wait?: 1; meet: string; need: string[]; note: string; route?: string[] }
const SHOES = 'کفش کوه‌پیمایی', WARM = 'لباس گرم', WATER = 'آب', EASY = 'کفش راحت', RUN = 'کفش دویدن';
/** روز هفته؛ نزدیک‌ترین روزی که دست‌کم ۱۲ ساعت دیگر باشد تا نمایش به ساعت حرکت نخورد */
const next = (wd: number, h: number) => { for (let i = 0; ; i++) { const day = dayOf(T + i * DAY); if (weekdayOf(day) === wd && atTehran(day, h) >= T + 12 * HOUR) return day; } };
const FUTURE: (P & { wd: number })[] = [
  { by: 'kaveh', wd: 4, act: 'hike', place: 'darakeh', h: 7, dur: 4, lv: 2, up: 450, cap: 4, in: ['arash'], meet: 'میدان درکه، کنار ایستگاه تاکسی', need: [SHOES, WARM, 'یک لیتر آب', 'صبحانهٔ سبک'], note: 'مسیر کنار رودخانه را آرام و بی‌عجله می‌رویم. در راه کم حرف می‌زنیم و یک بار برای چای می‌ایستیم.', route: ['g-darakeh'] },
  { by: 'niloofar', wd: 5, act: 'hike', place: 'darband', h: 8.5, dur: 3, lv: 1, up: 280, cap: 5, in: ['bardia'], cost: 600, meet: 'میدان سربند، پای مجسمهٔ کوهنورد', need: [EASY, WARM, WATER], note: 'تا پس‌قلعه می‌رویم و همان‌جا صبحانه می‌خوریم. برای بار اول هم مناسب است.' },
  { by: 'farzad', wd: 5, act: 'hike', place: 'kolakchal', h: 7, dur: 6, lv: 2, up: 800, cap: 6, in: ['omid', 'mahin'], cost: 900, meet: 'ورودی بالای پارک جمشیدیه', need: [SHOES, WARM, 'یک لیتر آب', 'باتوم'], note: 'یک ساعت در اردوگاه می‌مانیم و صبحانه می‌خوریم. بالای مسیر سردتر است.', route: ['g-autumn', 'g-path', 'g-shelter'] },
  { by: 'arash', wd: 2, act: 'walk', place: 'tochal', h: 15.25, dur: 2.5, lv: 2, km: 6, cap: 3, meet: 'ورودی بام، کنار نگهبانی', need: [EASY, WARM], note: 'غروب شهر را از بالا می‌بینیم. اگر دوربین دارید بیاورید.' },
  { by: 'farzad', wd: 4, act: 'hike', place: 'farahzad', h: 9, dur: 3, lv: 1, up: 250, cap: 4, meet: 'سردر اکوپارک فرحزاد', need: [EASY, WATER], note: 'راه کوتاه و کم‌شیب است و زیاد می‌ایستیم.' },
  { by: 'omid', wd: 0, act: 'run', place: 'mellat', h: 6.5, dur: 1, lv: 2, km: 6, cap: 2, meet: 'ورودی ولیعصر، روبه‌روی پله‌ها', need: [RUN], note: 'سه دور پارک پیش از کار. هر کیلومتر حدود هفت دقیقه.' },
  { by: 'yasaman', wd: 1, act: 'run', place: 'taleghani', h: 17, dur: 1, lv: 1, km: 4, cap: 1, meet: 'سر پل طبیعت، سمت طالقانی', need: [RUN, WATER], note: 'سرعتم کم است و دنبال یک نفر هستم که هر هفته با هم بدویم.' },
  { by: 'yasaman', wd: 6, act: 'run', place: 'laleh', h: 17.5, dur: 0.75, lv: 1, km: 4, cap: 3, in: ['negar'], meet: 'ورودی کارگر، کنار آب‌نما', need: [RUN], note: 'دوی سبک دور پارک. هر جا لازم شد راه می‌رویم.' },
  { by: 'leila', wd: 5, act: 'walk', place: 'pardisan', h: 15.5, dur: 1.5, lv: 1, km: 4, cap: 4, in: ['maryam'], women: 1, meet: 'در شمالی پردیسان', need: [EASY], note: 'آرام دور پارک راه می‌رویم. گفت‌وگو اجباری نیست.' },
  { by: 'negar', wd: 0, act: 'walk', place: 'nahj', h: 16, dur: 1.25, lv: 1, km: 3, cap: 2, meet: 'ورودی اصلی، کنار پارکینگ', need: [EASY], note: 'پیاده‌روی کوتاه بعد از کار، از ورودی تا انتهای بوستان و برگشت.' },
  { by: 'mahin', wd: 6, act: 'walk', place: 'lake', h: 9, dur: 2, lv: 2, km: 7, cap: 20, auto: 1, in: ['sara', 'hamed', 'leila'], meet: 'اسکلهٔ جنوبی دریاچه', need: [EASY, WATER, 'کلاه'], note: 'یک دور کامل دریاچه با هم. هر کس سرعت خودش را دارد و آخر مسیر منتظر همه می‌مانیم.' },
  { by: 'hamed', wd: 3, act: 'run', place: 'chitgar', h: 18, dur: 1.25, lv: 2, km: 9, cap: 4, meet: 'در اصلی چیتگر، کنار دوچرخه‌ها', need: [RUN, WATER, 'لباس روشن'], note: 'تمرین برای ده کیلومتر. سرعت یکنواخت می‌رویم.' },
  { by: 'maryam', wd: 2, act: 'walk', place: 'mellat', h: 19.5, dur: 1, lv: 1, km: 4, cap: 3, in: ['yasaman'], meet: 'ورودی ولیعصر، روبه‌روی پله‌ها', need: [EASY], note: 'بعد از کار دو دور پارک را راه می‌رویم و گپ می‌زنیم.' },
  { by: 'sara', wd: 5, act: 'walk', place: 'chitgar', h: 10, dur: 2, lv: 2, km: 6, cap: 15, wait: 1, meet: 'در اصلی چیتگر، کنار دوچرخه‌ها', need: [EASY, WATER], note: 'پیاده‌روی گروهی در پارک جنگلی، برای کسانی که تازه شروع کرده‌اند.' },
];
/* رد و بدل امتیاز: [ستارهٔ همراه به برگزارکننده، نظرش، ستارهٔ برگزارکننده به همراه، نظرش] */
type R = [number, string, number, string];
const PAST: (Omit<P, 'in' | 'cap' | 'need' | 'note'> & { ago: number; r: Record<string, R> })[] = [
  { by: 'kaveh', ago: 6, act: 'hike', place: 'kolakchal', h: 7.5, dur: 5, lv: 2, up: 750, meet: 'ورودی بالای پارک جمشیدیه', r: {
    mahin: [5, 'همه‌چیز را از قبل گفته بود و حواسش به نفر آخر بود.', 5, 'خوش‌قول و باحوصله.'], omid: [4, 'سرعت گروه برای من کمی زیاد بود.', 5, 'سر وقت آمد و سرعتش یکنواخت بود.'] } },
  { by: 'kaveh', ago: 13, act: 'hike', place: 'darakeh', h: 7.5, dur: 3.5, lv: 2, up: 420, meet: 'میدان درکه، کنار ایستگاه تاکسی', r: {
    niloofar: [5, 'مسیر را خوب می‌شناخت و اصلاً عجله نکرد.', 5, 'همراه آرامی بود و سر وقت رسید.'], arash: [5, 'بی‌سروصدا و منظم. از سکوت مسیر لذت بردم.', 4, 'برای عکس گرفتن چند بار ایستادیم، ولی خوب بود.'] } },
  { by: 'niloofar', ago: 8, act: 'walk', place: 'mellat', h: 16, dur: 1.5, lv: 1, km: 5, meet: 'ورودی ولیعصر، روبه‌روی پله‌ها', r: {
    elham: [5, 'سرعتش را با من هماهنگ کرد.', 5, 'آرام و خوش‌قول. دوباره با او می‌روم.'] } },
  { by: 'farzad', ago: 15, act: 'hike', place: 'darband', h: 8, dur: 4, lv: 2, up: 500, meet: 'میدان سربند، پای مجسمهٔ کوهنورد', r: {
    elham: [4, 'مسیر را خوب توضیح داد. کمی دیر برگشتیم.', 5, 'وسایلش کامل بود و با گروه هماهنگ می‌آمد.'], bardia: [5, 'پر از قصه دربارهٔ گیاه‌های مسیر.', 4, 'چند دقیقه دیر رسید، ولی همراه خوبی بود.'] } },
  { by: 'mahin', ago: 10, act: 'walk', place: 'laleh', h: 8.5, dur: 1.5, lv: 1, km: 4, meet: 'ورودی کارگر، کنار آب‌نما', r: {
    yasaman: [5, 'برای تازه‌کارها هم راحت بود.', 5, 'پرانرژی و سر وقت.'], elham: [5, '', 5, 'همراه خوب و دقیقی است.'], negar: [4, 'جمع گرمی بود.', 5, ''] } },
  { by: 'omid', ago: 9, act: 'run', place: 'mellat', h: 6.75, dur: 1, lv: 2, km: 6, meet: 'ورودی ولیعصر، روبه‌روی پله‌ها', r: {
    hamed: [5, 'سرعتش یکنواخت بود و تا آخر با هم رفتیم.', 5, 'قوی می‌دود و منتظر بقیه می‌ماند.'], maryam: [4, 'تمرین خوبی بود، فقط کمی زود شروع شد.', 5, ''] } },
  { by: 'leila', ago: 12, act: 'walk', place: 'pardisan', h: 15.5, dur: 1.5, lv: 1, km: 4, meet: 'در شمالی پردیسان', r: {
    sara: [5, 'آرام و بی‌عجله، همان که می‌خواستم.', 5, 'خوش‌صحبت و مودب.'], negar: [5, '', 4, 'همراه آرامی بود.'] } },
  { by: 'arash', ago: 20, act: 'walk', place: 'tochal', h: 15, dur: 2.5, lv: 2, km: 6, meet: 'ورودی بام، کنار نگهبانی', r: {
    niloofar: [5, 'جای خوبی برای عکس غروب پیدا کرد.', 5, 'با حوصله و خوش‌ذوق.'], bardia: [4, '', 5, 'سؤال‌های خوبی دربارهٔ شهر داشت.'] } },
  { by: 'maryam', ago: 17, act: 'walk', place: 'farahzad', h: 9, dur: 2, lv: 2, km: 6, meet: 'سردر اکوپارک فرحزاد', r: {
    leila: [4, 'کمی تندتر از چیزی بود که فکر می‌کردم.', 5, ''], farzad: [5, 'برنامه منظم بود و سر وقت برگشتیم.', 5, 'مسیر را بهتر از من بلد بود.'] } },
  { by: 'hamed', ago: 18, act: 'run', place: 'chitgar', h: 17, dur: 1.25, lv: 2, km: 8, meet: 'در اصلی چیتگر، کنار دوچرخه‌ها', r: {
    yasaman: [4, 'تند می‌دود، ولی سر هر دور منتظرم ماند.', 5, 'تا آخر مسیر آمد.'] } },
];
const PLAN = `INSERT INTO plans(id,host_id,activity,place_id,meet_text,starts_at,ends_at,level,ascent_m,distance_km,capacity,approved_capacity,wanted_capacity,auto_accept,women_only,shared_cost,needs,note,safety_ack_at,review,review_due_at,published_at,created_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
function addPlan(p: P, starts: number, created: number): string {
  const ends = starts + Math.round(p.dur * HOUR), pid = newId(), w = PEOPLE[p.by];
  if (p.lv < lvMin(p.act, p.dur, p.up, p.km) || (w.lv[p.act] ?? 0) < p.lv || telIn(p.note) || (p.women && w.g !== 'f')) throw new Error(`برنامهٔ ${p.by} در ${p.place} با قاعده‌ها نمی‌خواند`);
  const needs = inDark(starts, ends) && !p.need.includes(HEADLAMP) ? [...p.need, HEADLAMP] : p.need;
  run(PLAN, pid, id[p.by], p.act, p.place, p.meet, starts, ends, p.lv, p.act === 'hike' ? p.up! : null, p.act === 'hike' ? null : p.km!, p.cap, p.wait ? 10 : Math.max(10, p.cap), null, p.auto ?? 0, p.women ?? 0, p.cost ?? 0,
    JSON.stringify(needs), p.note, risky(p.act, p.lv, starts, ends) ? created : null, p.wait ? 'waiting' : null, p.wait ? created + DAY : null, p.wait ? null : created, created);
  return pid;
}
function join_(plan: string, who: string, at: number, starts: number, text: string) {
  const r = newId();
  run("INSERT INTO requests(id,plan_id,user_id,via,status,created_at,expires_at,remind_at,reminded_at) VALUES(?,?,?,'request','pending',?,?,?,?)", r, plan, id[who], at, Math.min(at + DAY, starts - 3 * HOUR), at + 2 * HOUR, at + 2 * HOUR);
  run('INSERT INTO messages(request_id,author_id,body,client_id,created_at) VALUES(?,?,?,?,?)', r, id[who], text, newId(), at);
  run("UPDATE requests SET status='accepted',decided_at=? WHERE id=?", at + HOUR, r);
}
const HI = ['سلام، من هم دوست دارم بیایم.', 'سلام، این مسیر را قبلاً نرفته‌ام. برای من مناسب است؟', 'سلام، سر وقت می‌رسم. خوشحال می‌شوم همراه شما باشم.'];
let kavehPlan = '', kavehDay = ''; const routes: [string, string, string][] = [];
tx(() => {
  for (const [k, w] of Object.entries(PEOPLE)) addUser(k, w);
  addUser('operator', { n: 'تیم بیا', a: 32, g: 'f', job: null, ar: null, lv: {}, fd: [], pl: [], q: [null, null, null], i: [] }, 1);
  for (const [k, code] of CODES) run('INSERT INTO invite_codes(id,code_hash,issued_to,user_id,created_at) VALUES(?,?,?,?,?)', newId(), sha(normCode(code)), PEOPLE[k]?.n ?? 'اپراتور', id[k], START);
  /* گذشته: امتیاز هر دو طرف ثبت شده، پس دیده می‌شود */
  for (const p of PAST) {
    const day = dayOf(T - p.ago * DAY), starts = atTehran(day, p.h), ended = starts + Math.round((p.dur + 0.5) * HOUR), who = Object.keys(p.r);
    const pid = addPlan({ ...p, cap: who.length + 1, need: [EASY, WATER], note: '' }, starts, starts - 6 * DAY);
    who.forEach((k, i) => join_(pid, k, starts - 5 * DAY + i * HOUR, starts, HI[i % HI.length]));
    run("UPDATE plans SET ended_at=?,ended_by='host' WHERE id=?", ended, pid);
    for (const [k, [s1, c1, s2, c2]] of Object.entries(p.r)) {
      run('INSERT INTO ratings(id,plan_id,rater_id,ratee_id,stars,comment,created_at) VALUES(?,?,?,?,?,?,?)', newId(), pid, id[k], id[p.by], s1, c1, ended + 3 * HOUR);
      run('INSERT INTO ratings(id,plan_id,rater_id,ratee_id,stars,comment,created_at) VALUES(?,?,?,?,?,?,?)', newId(), pid, id[p.by], id[k], s2, c2, ended + 5 * HOUR);
    }
  }
  /* همراه‌های من: الهام با نیلوفر و مهین؛ کاوه با آرش و نیلوفر. الهام و کاوه هنوز هیچ برنامهٔ مشترکی ندارند. */
  for (const [a, b] of [['elham', 'niloofar'], ['elham', 'mahin'], ['kaveh', 'arash'], ['kaveh', 'niloofar']]) {
    const [x, y] = [id[a], id[b]].sort(); run('INSERT INTO companions(id,user_a,user_b,a_yes_at,b_yes_at) VALUES(?,?,?,?,?)', newId(), x, y, T - 4 * DAY, T - 4 * DAY + HOUR);
  }
  for (const p of FUTURE) {
    const day = next(p.wd, p.h), starts = atTehran(day, p.h), created = T - 30 * HOUR, pid = addPlan(p, starts, p.wait ? T - 2 * HOUR : created);
    if (p.by === 'kaveh') { kavehPlan = pid; kavehDay = day; }
    /* درخواست ۲۶ ساعت پیش داده و یک ساعت بعد قبول شده */
    (p.in ?? []).forEach((k, i) => join_(pid, k, T - 26 * HOUR + i * 600, Math.max(starts, T + 2 * DAY), HI[i % HI.length]));
    for (const f of p.route ?? []) routes.push([pid, p.by, f]);
  }
  for (const [k, body, at] of [['kaveh', 'سلام. هوای آن روز را شب قبل نگاه می‌کنم و همین‌جا می‌نویسم.', 20], ['arash', 'ممنون. من فلاسک چای می‌آورم.', 19]] as const)
    run('INSERT INTO messages(plan_id,author_id,body,client_id,created_at) VALUES(?,?,?,?,?)', kavehPlan, id[k], body, newId(), T - at * HOUR);
});
for (const [k, w] of Object.entries(PEOPLE)) if (w.img) run('UPDATE users SET photo_id=? WHERE id=?', await saveImage(readFileSync(join(IMG, w.img + '.jpg')), { owner: id[k], plan: null, kind: 'profile' }), id[k]);
for (const [pid, by, f] of routes) await saveImage(readFileSync(join(IMG, f + '.jpg')), { owner: id[by], plan: pid, kind: 'route' });
const n = (t: string) => get<{ n: number }>(`SELECT count(*) n FROM ${t}`)!.n;
console.log(`ساخته شد: ${n('users')} حساب، ${n('plans')} برنامه (${FUTURE.length} پیش رو)، ${n('ratings')} امتیاز. امروز: ${today}؛ برنامهٔ کاوه: ${kavehDay}`);
console.log(`کدهای ورود: ${CODES.map(([k, c]) => `${k}=${c}`).join('  ')}`);
