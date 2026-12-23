/** معیارها ← جملهٔ کوتاه و برچسب‌ها. برداشتن هر معیار یعنی ساختن جملهٔ تازه و پرسیدن دوباره از سرور. */
import type { Activity, DayPart, SearchCriteria } from '@shared/contract.ts';
import { ACTIVITY, LEVEL, PART, WEEKDAY, dayOf, weekdayOf } from '@shared/rules.ts';
import { dayText, joint, pdate } from '@shared/format.ts';
import { PLACES, placeOf } from '@shared/places.ts';
const DAYMS = 864e5, gap = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAYMS);
const REGION = { n: 'شمال تهران', w: 'غرب تهران', c: 'مرکز تهران' } as const;
export const none = (): SearchCriteria => ({ activity: null, day: null, day_to: null, not_weekdays: [], parts: [], place_ids: [], level: null, quiet: false, talkative: false, two: false, women_only: false, companion: null, date_note: null });
export function placeWords(ids: string[]): string {
  for (const r of ['n', 'w', 'c'] as const) { const l = PLACES.filter((p) => p.region === r); if (ids.length > 2 && ids.length === l.length && l.every((p) => ids.includes(p.id))) return REGION[r]; }
  return joint(ids.map((i) => placeOf(i)?.name ?? '').filter(Boolean));
}
export function partWords(p: DayPart[]): string {
  if (p.length === 1) return p[0] === 'morning' ? 'قبل از ظهر' : PART[p[0]];
  const morning = p.includes('dawn') && p.includes('morning'); return joint([...(morning ? ['صبح'] : []), ...p.filter((x) => !morning || (x !== 'dawn' && x !== 'morning')).map((x) => (x === 'morning' ? 'قبل از ظهر' : PART[x]))]);
}
/** بازهٔ چندروزه به زبان خود آدم: آخر هفته، هفتهٔ بعد، پنجشنبه و جمعه */
function range(day: string, to: string): string {
  const today = dayOf(Date.now() / 1000), far = gap(today, day), n = gap(day, to), a = weekdayOf(day), toSat = ((6 - weekdayOf(today) + 7) % 7) || 7;
  const week = far >= toSat ? (far < toSat + 7 ? 'هفتهٔ بعد' : 'دو هفته بعد') : '';
  if (n === 6 && a === 6 && week) return week;
  if (a === 4 && n === 1) return week ? `${week}، پنجشنبه و جمعه` : 'آخر هفته';
  if (far === 0 && weekdayOf(to) === 5 && n > 1) return 'این هفته';
  if (far <= 2 && n >= 3 && far + n >= 5) return 'وسط هفته';
  return `${week ? week + '، ' : ''}${WEEKDAY[a]} و ${WEEKDAY[weekdayOf(to)]}`;
}
export const dayWords = (c: SearchCriteria) => (!c.day ? '' : c.day_to ? range(c.day, c.day_to) : dayText(c.day));
/** جمله‌ای که سرور همان معیارها را از آن می‌خواند */
export const speak = (c: SearchCriteria): string => [
  [c.activity && ACTIVITY[c.activity], placeWords(c.place_ids)].filter(Boolean).join(' '),
  c.day && !c.day_to ? pdate(c.day) : dayWords(c), partWords(c.parts), c.level ? `سطح ${LEVEL[c.level]}` : '',
  c.companion ? `با ${c.companion.name}` : '', c.quiet ? 'با یکی کم‌حرف' : c.talkative ? 'با یکی خوش‌صحبت' : '', c.two ? 'دو نفره' : '', c.women_only ? 'فقط خانم‌ها' : '',
  c.not_weekdays.length ? `به‌جز ${joint(c.not_weekdays.map((d) => WEEKDAY[d]))}` : '',
].filter(Boolean).join('، ');
type Key = 'activity' | 'place' | 'day' | 'part' | 'level' | 'companion' | 'talk' | 'two' | 'women' | 'not';
export const chipsOf = (c: SearchCriteria): [Key, string][] => ([
  ['activity', c.activity && ACTIVITY[c.activity]], ['place', placeWords(c.place_ids)], ['day', dayWords(c)], ['part', partWords(c.parts)], ['level', c.level && `سطح ${LEVEL[c.level]}`],
  ['companion', c.companion && `با ${c.companion.name}`], ['talk', c.quiet ? 'کم‌حرف' : c.talkative ? 'خوش‌صحبت' : ''], ['two', c.two && 'دو نفره'], ['women', c.women_only && 'ویژهٔ خانم‌ها'], ['not', c.not_weekdays.length > 0 && `به‌جز ${joint(c.not_weekdays.map((d) => WEEKDAY[d]))}`],
] as [Key, string | false | null][]).filter((x): x is [Key, string] => !!x[1]);
export function without(c: SearchCriteria, k: Key): SearchCriteria {
  const n = { ...c, date_note: null };
  if (k === 'activity') n.activity = null; else if (k === 'place') n.place_ids = []; else if (k === 'day') n.day = n.day_to = null; else if (k === 'part') n.parts = []; else if (k === 'level') n.level = null;
  else if (k === 'companion') n.companion = null; else if (k === 'talk') n.quiet = n.talkative = false; else if (k === 'two') n.two = false; else if (k === 'women') n.women_only = false; else n.not_weekdays = [];
  return n;
}
/** فرم برنامهٔ تازه با همین معیارها */
export function newHref(c: SearchCriteria, woman: boolean): string {
  const q = new URLSearchParams(), put = (k: string, v: string | null | undefined | false) => v && q.set(k, v);
  put('place', c.place_ids.length === 1 && c.place_ids[0]); put('activity', c.activity); put('day', !c.day_to && c.day);
  put('part', c.parts.length === 1 ? c.parts[0] : c.parts.length === 2 && c.parts.includes('morning') && 'morning'); put('capacity', c.two && '1'); put('women', c.women_only && woman && '1'); put('with', c.companion?.id);
  const s = q.toString(); return '/new/' + (s ? '?' + s : '');
}
export const ACTS: Activity[] = ['hike', 'walk', 'run'];
