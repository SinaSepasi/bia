/** پروفایل دیگری */
import { get } from '../core/db.ts';
import { Fail, type Route } from '../core/http.ts';
import { blocked, canSeeFull, personFull, personPublic } from '../core/access.ts';
import type { UserView } from '../../shared/contract.ts';
import { pairState } from './companions.ts';
import { storiesOf } from './media.ts';

/** با هم برنامه یا گفت‌وگو داشته‌اند؛ همان شرطی که POST /reports می‌سنجد */
export const hadContact = (x: string, y: string) => !!get(`SELECT 1 FROM requests r JOIN plans p ON p.id=r.plan_id WHERE (p.host_id=?1 AND r.user_id=?2) OR (p.host_id=?2 AND r.user_id=?1)
  UNION ALL SELECT 1 FROM requests a JOIN requests b ON b.plan_id=a.plan_id WHERE a.user_id=?1 AND b.user_id=?2
    AND a.status IN('accepted','left','removed','closed') AND b.status IN('accepted','left','removed','closed')
  UNION ALL SELECT 1 FROM companions WHERE user_a=min(?1,?2) AND user_b=max(?1,?2) LIMIT 1`, x, y);

export const routes: Route[] = [
  { method: 'GET', path: '/users/:id', auth: 'any', run({ params: { id }, user }): UserView {
    if (!get('SELECT 1 FROM users WHERE id=? AND closed_at IS NULL', id) || (user && blocked(user.id, id))) throw new Fail('not_found');
    const full = !!user && (user.id === id || canSeeFull(user, id)), pair = user ? pairState(user.id, id) : { state: 'none' as const, id: null };
    return { person: full ? personFull(id, user) : personPublic(id, user), full, companion: pair.state, companion_id: pair.id,
      can_report: !!user && user.id !== id && hadContact(user.id, id), blocked: false, stories: storiesOf(id, user) };
  } },
];
