import { WEEKDAY, dayOf, weekdayOf } from '@shared/rules.ts';
import { hm, pdate } from '@shared/format.ts';
/** روز گذشته: امروز، دیروز، نام روز تا یک هفته، بعد تاریخ */
export function pastDay(at: number): string {
  const d = dayOf(at), n = Math.round((Date.parse(dayOf(Date.now() / 1000)) - Date.parse(d)) / 864e5);
  return n === 0 ? 'امروز' : n === 1 ? 'دیروز' : n > 1 && n < 7 ? WEEKDAY[weekdayOf(d)] : `${WEEKDAY[weekdayOf(d)]} ${pdate(d)}`;
}
export const shortWhen = (at: number) => { const d = pastDay(at); return d === 'امروز' ? hm(at) : d; };
/** نوار بی‌اینترنتی */
export const savedText = (at: number) => { const d = pastDay(at); return `اینترنت وصل نیست. آخرین به‌روزرسانی: ${d === 'امروز' ? '' : d + ' '}ساعت ${hm(at)}`; };
