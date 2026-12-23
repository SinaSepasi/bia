import { Fail, type Ctx, type Route, type UserRow } from '../core/http.ts';
import { all, get, newId, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { emit } from '../core/events.ts';
import { blocked, isMember, mini, planCard, newsTitle, visiblePlan } from '../core/access.ts';
import { DAY } from '../../shared/rules.ts';
import type { RatingPage } from '../../shared/contract.ts';

function ended(id: string, me: UserRow) {
  const p = visiblePlan(id, me);
  if (!p || !isMember(id, me.id)) throw new Fail('not_found');
  if (!p.ended_at) throw new Fail('not_now');
  return p;
}
function page(id: string, me: UserRow): RatingPage {
  const p = ended(id, me);
  /* فقط حاضران؛ کسی که نیامدنش تأیید شده نه امتیاز می‌دهد و نه می‌گیرد */
  const here = all<{ user_id: string; role: 'host' | 'companion' }>('SELECT user_id,role FROM attended WHERE plan_id=?', id), mine = here.find((x) => x.user_id === me.id)?.role;
  const people = here.filter((x) => mine && x.role !== mine && !blocked(me.id, x.user_id)).map((x) => ({
    person: mini(x.user_id, me), role: x.role,
    given: get<{ stars: number; text: string }>('SELECT stars,comment text FROM ratings WHERE plan_id=? AND rater_id=? AND ratee_id=?', id, me.id, x.user_id) ?? null,
    locked: !!get("SELECT 1 FROM no_shows n JOIN no_show_claims k ON k.no_show_id=n.id WHERE n.plan_id=? AND n.status='open' AND ((n.absent_id=? AND k.by_id=?) OR (n.absent_id=? AND k.by_id=?))", id, me.id, x.user_id, x.user_id, me.id),
  }));
  return { plan: planCard(p, me), until: p.ended_at! + 3 * DAY, people };
}
function rate(c: Ctx): RatingPage {
  const { user_id, stars } = c.body ?? {}, text = String(c.body?.text ?? '').trim();
  if (typeof user_id !== 'string' || !Number.isInteger(stars) || stars < 1 || stars > 5 || text.length > 500) throw new Fail('bad_input');
  const id = c.params.id, p = ended(id, c.me);
  tx(() => {
    const old = get('SELECT stars,comment FROM ratings WHERE plan_id=? AND rater_id=? AND ratee_id=?', id, c.me.id, user_id);
    /* امتیاز ثبت‌شده عوض نمی‌شود؛ فرستادن دوبارهٔ همان چیز بی‌اثر است */
    if (old) { if (old.stars === stars && old.comment === text) return; throw new Fail('closed'); }
    run('INSERT INTO ratings(id,plan_id,rater_id,ratee_id,stars,comment,created_at) VALUES(?,?,?,?,?,?,?)', newId(), id, c.me.id, user_id, stars, text, now());
    if (get('SELECT 1 FROM ratings_due WHERE plan_id=? AND rater_id=? AND ratee_id=? AND reveal_at<=?', id, user_id, c.me.id, now()))
      for (const u of [c.me.id, user_id]) emit(u, 'rating_visible', { plan: id, title: newsTitle(p) });
  });
  return page(id, c.me);
}
export const routes: Route[] = [
  { method: 'GET', path: '/plans/:id/ratings', auth: 'user', run: (c) => page(c.params.id, c.me) },
  { method: 'POST', path: '/plans/:id/ratings', auth: 'user', run: rate },
];
