/** جست‌وجو با جمله. فقط می‌خواند؛ ثبت و درخواست همیشه با لمس خود کاربر است. */
import type { PersonMini, PlanCard, SearchResult } from '../../shared/contract.ts';
import { QUESTIONS, dayOf, weekdayOf } from '../../shared/rules.ts';
import { Fail, type Route, type UserRow } from '../core/http.ts';
import { all } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { mini, openPlans, planCard } from '../core/access.ts';
import { parse, type Parsed } from './search/parse.ts';
import { askModel } from './search/model.ts';
type Relax = SearchResult['relaxed'][number];
/** کسانی که کاربر با آن‌ها در برنامه‌ای حاضر بوده؛ نام بقیه هیچ نتیجه‌ای نمی‌دهد */
const met = (me: UserRow): PersonMini[] => all<{ id: string }>(`SELECT DISTINCT b.user_id id FROM attended a JOIN attended b ON b.plan_id=a.plan_id AND b.user_id<>a.user_id JOIN users u ON u.id=b.user_id
  WHERE a.user_id=? AND u.closed_at IS NULL AND NOT EXISTS(SELECT 1 FROM blocked_pairs WHERE x=a.user_id AND y=b.user_id)`, me.id).map((r) => mini(r.id, me));
const json = <T>(s: string, d: T): T => { try { return JSON.parse(s) ?? d; } catch { return d; } };

export function find(q: Parsed, me: UserRow | null): Pick<SearchResult, 'exact' | 'relaxed' | 'plans'> {
  const c = q.criteria, t = now(), days = q.days && new Set(q.days);
  const pool = openPlans(me).filter((p) => p.host_id !== me?.id && p.starts_at > t).map((p) => ({ p, card: planCard(p, me) })).filter(({ card }) => card.left > 0
    && (!q.acts.length || q.acts.includes(card.activity)) && !c.not_weekdays.includes(weekdayOf(card.day)) && !q.not_days.includes(card.day) && !q.not_places.includes(card.place_id) && (!c.women_only || card.women_only));
  const soft: [Relax, boolean, (x: PlanCard) => boolean][] = [
    ['part', c.parts.length > 0, (x) => c.parts.includes(x.part)],
    ['place', c.place_ids.length > 0, (x) => c.place_ids.includes(x.place_id)],
    ['day', !!days, (x) => days!.has(x.day)],
  ];
  let on = soft.filter((f) => f[1]); const relaxed: Relax[] = [];
  let hit = pool.filter(({ card }) => on.every((f) => f[2](card)));
  while (!hit.length && on.length) { relaxed.push(on[0][0]); on = on.slice(1); hit = pool.filter(({ card }) => on.every((f) => f[2](card))); }
  const free = json<number[]>(me?.free_days ?? '[]', []), mine = json<string[]>(me?.places ?? '[]', []), talk = c.quiet ? 1 : c.talkative ? 0 : null;
  const rows = hit.map(({ p, card }) => {
    const known = !!c.companion && card.host.id === c.companion.id, voice = talk != null && card.host.answers[0] === talk, two = c.two && card.capacity === 1, day = free.includes(weekdayOf(card.day)), place = mine.includes(card.place_id);
    const why = [known && `با ${card.host.name} قبلاً رفته‌اید`, voice && (talk ? 'سکوت را دوست دارد' : 'در راه گفت‌وگو می‌کند'), two && 'برای یک همراه است', day && 'روز آزاد شماست', place && 'در محدودهٔ شماست', ...card.common.filter((x) => !(voice && x === QUESTIONS[0].both[talk!]))].filter((x): x is string => !!x).slice(0, 4);
    return { card, why, key: [known, voice, two, day, place].map(Number).concat(card.common.length), at: p.starts_at };
  });
  rows.sort((a, b) => { for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return b.key[i] - a.key[i]; return a.at - b.at; });
  return { exact: !relaxed.length && hit.length > 0 && (!c.companion || rows.some((r) => r.key[0])), relaxed: hit.length ? relaxed : [], plans: rows.map((r) => ({ ...r.card, why: r.why })) };
}

export const routes: Route[] = [
  { method: 'POST', path: '/search', auth: 'any', run: async ({ body, user }): Promise<SearchResult> => {
    const text = typeof body?.text === 'string' ? body.text.trim() : ''; if (!text || text.length > 400) throw new Fail('bad_input', { field: 'text' }, 400);
    let q = parse(text, now(), user ? met(user) : []), used_model = false;
    if (!q.understood) { const m = await askModel(text, dayOf(now())); if (m) { q = m; used_model = true; } }
    return { criteria: q.criteria, understood: q.understood, used_model, ...find(q, user) };
  } },
];
