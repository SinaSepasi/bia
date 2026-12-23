import { WEEKDAY, dayOf, hourOf, weekdayOf } from './rules.ts';
export const fa = (s: unknown) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]);
export const num = (n: number) => fa(String(n).replace(/\B(?=(\d{3})+$)/g, '٬'));
export const dec = (n: number) => fa(String(n).replace('.', '٫'));
export const joint = (l: string[]) => (l.length < 2 ? l[0] ?? '' : l.slice(0, -1).join('، ') + ' و ' + l.at(-1));
export const hm = (s: number) => { let h = hourOf(s), a = Math.floor(h + 1e-6), m = Math.round((h - a) * 60); if (m === 60) { a++; m = 0; } return fa(a + ':' + String(m).padStart(2, '0')); };
export const pdate = (day: string) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(day + 'T00:00:00Z'));
export const dayText = (day: string, today = dayOf(Date.now() / 1000)) => {
  const n = Math.round((Date.parse(day) - Date.parse(today)) / 864e5);
  return n === 0 ? 'امروز' : n === 1 ? 'فردا' : n > 1 && n < 7 ? WEEKDAY[weekdayOf(day)] : `${WEEKDAY[weekdayOf(day)]} ${pdate(day)}`;
};
export const toman = (k: number) => { const m = Math.floor(k / 1000), r = k % 1000; return m ? `${fa(m)} میلیون${r ? ` و ${fa(r)} هزار` : ''} تومان` : `${fa(r)} هزار تومان`; };
export const deadline = (s: number) => `${dayText(dayOf(s))} ساعت ${hm(s)}`;
export const planTitle = (activity: string, place: string) => `${activity} ${place}`;
