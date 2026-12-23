import type { Activity, Answers, DayPart, Level } from './contract.ts';
export const EVENT_LEAD_HOURS = 48, MAX_DAYS = 14, PLAN_MAX = 10, EVENT_MAX = 100, WEEKLY_REQUESTS = 10, MESSAGES_BEFORE = 5;
export const TERMS_VERSION = '1', TEHRAN = 12600, HOUR = 3600, DAY = 86400;
export const ACTIVITY: Record<Activity, string> = { hike: 'کوه‌پیمایی', walk: 'پیاده‌روی', run: 'دویدن' };
export const LEVEL = ['', 'سبک', 'متوسط', 'سنگین'];
export const LEVEL_HIKE = ['', 'تا ۳ ساعت و ۳۰۰ متر صعود', 'تا ۶ ساعت و ۸۰۰ متر صعود', 'بیشتر از ۶ ساعت یا ۸۰۰ متر صعود'];
export const LEVEL_CITY = ['', 'تا ۵ کیلومتر', 'تا ۱۰ کیلومتر', 'بیشتر از ۱۰ کیلومتر'];
export const levelText = (a: Activity, l: Level) => (a === 'hike' ? LEVEL_HIKE : LEVEL_CITY)[l];
export const PART: Record<DayPart, string> = { dawn: 'صبح زود', morning: 'صبح', noon: 'ظهر', evening: 'عصر', night: 'شب' };
export const WEEKDAY = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
export const INTERESTS = ['عکاسی', 'کتاب', 'پرنده‌نگری', 'موسیقی', 'آشپزی', 'گیاه‌شناسی', 'تاریخ تهران', 'زبان انگلیسی'];
export const QUESTIONS: { q: string; a: string[]; both: string[] }[] = [
  { q: 'در راه بیشتر', a: ['گفت‌وگو می‌کنم', 'سکوت را دوست دارم', 'بستگی به جمع دارد'], both: ['هر دو در راه گفت‌وگو می‌کنید', 'هر دو سکوت را دوست دارید', 'هر دو با جمع هماهنگ می‌شوید'] },
  { q: 'سرعت من', a: ['یکنواخت و پیوسته', 'آرام با توقف زیاد', 'تند'], both: ['سرعت هر دو یکنواخت است', 'هر دو آرام و با توقف می‌روید', 'هر دو تند می‌روید'] },
  { q: 'قرار صبح زود', a: ['راحت بیدار می‌شوم', 'از ۸ به بعد بهتر است', 'فرقی ندارد'], both: ['هر دو صبح زود راحت بیدار می‌شوید', 'هر دو از ۸ به بعد راحت‌ترید', 'ساعت قرار برای هیچ‌کدام فرقی ندارد'] },
];
export const SAFETY = ['این مسیر را خودم قبلاً رفته‌ام', 'وسایل لازم را از همه می‌پرسم', 'روز قبل هوا را می‌بینم'];
export const HEADLAMP = 'چراغ پیشانی';
export const commonOf = (a: Answers, b: Answers, ia: string[], ib: string[]) => [
  ...QUESTIONS.flatMap((q, i) => (a[i] != null && a[i] === b[i] ? [q.both[a[i]!]] : [])),
  ...ia.filter((x) => ib.includes(x)).map((x) => `هر دو به ${x} علاقه دارید`),
];
export const lvMin = (a: Activity, hours: number, ascent: number | null | undefined, km: number | null | undefined): Level =>
  a === 'hike' ? (hours > 6 || (ascent ?? 0) > 800 ? 3 : hours > 3 || (ascent ?? 0) > 300 ? 2 : 1) : (km ?? 0) > 10 ? 3 : (km ?? 0) > 5 ? 2 : 1;
export const partOf = (hour: number): DayPart => (hour < 8 ? 'dawn' : hour < 11 ? 'morning' : hour < 15 ? 'noon' : hour < 19 ? 'evening' : 'night');
const local = (s: number) => new Date((s + TEHRAN) * 1000);
export const hourOf = (s: number) => { const d = local(s); return d.getUTCHours() + d.getUTCMinutes() / 60; };
export const dayOf = (s: number) => local(s).toISOString().slice(0, 10);
export const weekdayOf = (day: string) => new Date(day + 'T00:00:00Z').getUTCDay();
/** ثانیهٔ UTC از روز و ساعت تهران (ساعت اعشاری) */
export const atTehran = (day: string, hour: number) => Date.parse(day + 'T00:00:00Z') / 1000 - TEHRAN + Math.round(hour * 3600);
const digits = (s: string) => s.replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
export const toEn = digits;
/** شمارهٔ موبایل یا ثابت تهران در متن */
export const telIn = (t: string) => /(?:\+?98|0)?9\d{9}|021\d{8}/.test(digits(t || '').replace(/[\s\u200c.\-_()،,]/g, ''));
export const expiresAt = (now: number, starts: number) => (starts - now <= 3 * HOUR ? starts : Math.min(now + DAY, starts - 3 * HOUR));
const RAD = Math.PI / 180, LAT = 35.76, LON = 51.39;
/** طلوع و غروب تهران، ساعت اعشاری */
export function sunTimes(day: string): { rise: number; set: number } {
  const date = new Date(day + 'T00:00:00Z');
  const solar = (h: number) => {
    const n = Math.floor((+date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5), g = ((2 * Math.PI) / 365) * (n + (h - 12) / 24);
    return {
      eq: 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)),
      d: 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g),
    };
  };
  const one = (k: number) => {
    let h = k < 0 ? 7 : 17;
    for (let i = 0; i < 3; i++) {
      const { eq, d } = solar(h), f = LAT * RAD;
      const ha = Math.acos(Math.cos(90.833 * RAD) / (Math.cos(f) * Math.cos(d)) - Math.tan(f) * Math.tan(d)) / RAD;
      h = (720 - 4 * LON - eq + k * 4 * ha + 210) / 60;
    }
    return h;
  };
  return { rise: one(-1), set: one(1) };
}
export const inDark = (starts: number, ends: number) => { const s = sunTimes(dayOf(starts)); return hourOf(starts) < s.rise || hourOf(ends) > s.set; };
/** برنامه‌ای که سه تأیید ایمنی می‌خواهد */
export const risky = (a: Activity, level: Level, starts: number, ends: number) => a === 'hike' && (level === 3 || inDark(starts, ends));
export function share(total: number, people: number) { const x = total / people, r = Math.round(x); return { value: r, exact: r === x }; }
