import { Fail, type Ctx, type Route } from '../core/http.ts';
import { all, get, newId, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { emit } from '../core/events.ts';
import { isMember, planRow, newsTitle, visiblePlan } from '../core/access.ts';
import { DAY } from '../../shared/rules.ts';

/** نتیجهٔ پرونده؛ ثبت‌کننده‌ها خبر می‌گیرند و وقتی خودکار تأیید شده، خود فرد هم. داخل tx صدا زده می‌شود. */
export function settle(n: { id: string; plan_id: string; absent_id: string }, status: 'confirmed' | 'denied', auto = false) {
  run('UPDATE no_shows SET status=? WHERE id=?', status, n.id);
  const title = newsTitle(planRow(n.plan_id)!), to = all<{ by_id: string }>('SELECT by_id FROM no_show_claims WHERE no_show_id=?', n.id).map((x) => x.by_id);
  for (const u of auto ? [...to, n.absent_id] : to) emit(u, 'no_show_result', { plan: n.plan_id, ref: n.id, title });
}
function file(c: Ctx) {
  const id = c.params.id, ids: unknown = c.body?.user_ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 101 || ids.some((x) => typeof x !== 'string')) throw new Fail('bad_input');
  const p = visiblePlan(id, c.me), t = now();
  if (!p || !isMember(id, c.me.id)) throw new Fail('not_found');
  if (p.cancelled_at || t < p.starts_at || (p.ended_at && t > p.ended_at + DAY)) throw new Fail('not_now');
  /* فقط کسی که سر قرار بوده ثبت می‌کند */
  if (get("SELECT 1 FROM no_shows WHERE plan_id=? AND absent_id=? AND status='confirmed'", id, c.me.id)) throw new Fail('forbidden');
  tx(() => {
    for (const u of new Set(ids as string[])) {
      if (u === c.me.id || !isMember(id, u)) throw new Fail('bad_input');
      const old = get<{ id: string; status: string }>('SELECT id,status FROM no_shows WHERE plan_id=? AND absent_id=?', id, u);
      /* هر نفر در هر برنامه یک پرونده دارد؛ پروندهٔ بسته‌شده دوباره باز نمی‌شود */
      if (old && old.status !== 'open') continue;
      const nid = old?.id ?? newId();
      if (!old) {
        run('INSERT INTO no_shows(id,plan_id,absent_id,created_at,answer_by) VALUES(?,?,?,?,?)', nid, id, u, t, t + DAY);
        emit(u, 'no_show_filed', { plan: id, ref: nid, title: newsTitle(p) });
      }
      run('INSERT OR IGNORE INTO no_show_claims(no_show_id,by_id,created_at) VALUES(?,?,?)', nid, c.me.id, t);
    }
  });
}
function answer(c: Ctx) {
  if (typeof c.body?.came !== 'boolean') throw new Fail('bad_input');
  tx(() => {
    const n = get('SELECT * FROM no_shows WHERE id=? AND absent_id=?', c.params.id, c.me.id);
    if (!n) throw new Fail('not_found');
    if (n.status !== 'open' || n.answer_by <= now()) throw new Fail('closed');
    settle(n, c.body.came ? 'denied' : 'confirmed');
  });
}
export const routes: Route[] = [
  { method: 'POST', path: '/plans/:id/no-shows', auth: 'user', run: file },
  { method: 'POST', path: '/no-shows/:id/answer', auth: 'user', run: answer },
];
