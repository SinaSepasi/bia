import { Fail, type Ctx, type Route } from '../core/http.ts';
import { all, get, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { mini, planRow, titleOf } from '../core/access.ts';
import { closeRequest, leavePlan, sweep } from '../core/lifecycle.ts';
import type { BlockPreview } from '../../shared/contract.ts';

const AHEAD = 'p.starts_at>? AND p.cancelled_at IS NULL AND p.ended_at IS NULL';
const target = (id: unknown, me: string) => {
  if (typeof id !== 'string' || id === me) throw new Fail('bad_input');
  if (!get('SELECT 1 FROM users WHERE id=?', id)) throw new Fail('not_found');
  return id;
};
/** درخواست‌های بین دو نفر در برنامه‌های پیش رو که یکی از آن‌ها برگزارکننده است */
const between = (a: string, b: string) => all<{ id: string; plan_id: string; user_id: string; status: string }>(
  `SELECT r.id,r.plan_id,r.user_id,r.status FROM requests r JOIN plans p ON p.id=r.plan_id
   WHERE r.status IN('pending','accepted') AND ${AHEAD} AND ((p.host_id=? AND r.user_id=?) OR (p.host_id=? AND r.user_id=?)) ORDER BY p.starts_at`, now(), a, b, b, a);
const together = (a: string, b: string) => all<{ id: string }>(
  `SELECT p.id FROM plans p JOIN requests x ON x.plan_id=p.id AND x.user_id=? AND x.status='accepted' JOIN requests y ON y.plan_id=p.id AND y.user_id=? AND y.status='accepted'
   WHERE ${AHEAD} ORDER BY p.starts_at`, a, b, now()).map((x) => x.id);
const named = (ids: string[]) => ids.map((id) => ({ id, title: titleOf(planRow(id)!) }));

const preview = (me: string, u: string): BlockPreview => ({ cancelled: named(between(me, u).filter((r) => r.status === 'accepted').map((r) => r.plan_id)), shared: named(together(me, u)) });

/** داخل tx صدا زده می‌شود. برنامهٔ در جریان دست نمی‌خورد و به طرف مقابل از خود مسدودی خبری نمی‌رود. */
export function blockUser(me: string, u: string, leave: string[] = []) {
  sweep();
  const shared = together(me, u);
  if (leave.some((id) => !shared.includes(id))) throw new Fail('bad_input');
  /* اول خود مسدودی: چرخهٔ برنامه از روی آن می‌فهمد خبر فقط به طرف مقابل برود */
  run('INSERT OR IGNORE INTO blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)', me, u, now());
  for (const r of between(me, u)) r.status === 'accepted' ? leavePlan(r.plan_id, r.user_id, 'blocked') : closeRequest(r.id, 'blocked');
  for (const id of new Set(leave)) leavePlan(id, me, 'left');
  run("UPDATE invitations SET status='closed',decided_at=? WHERE status='pending' AND ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?))", now(), me, u, u, me);
  /* همراهی تمام می‌شود و رفع مسدودی آن را برنمی‌گرداند */
  run('UPDATE companions SET a_yes_at=NULL,b_yes_at=NULL,a_no_at=NULL,b_no_at=NULL WHERE user_a=? AND user_b=?', ...[me, u].sort());
}
function block(c: Ctx) {
  const u = target(c.body?.user_id, c.me.id), leave = c.body.leave_plan_ids ?? [];
  if (!Array.isArray(leave) || leave.some((x) => typeof x !== 'string')) throw new Fail('bad_input');
  tx(() => blockUser(c.me.id, u, leave));
}
export const routes: Route[] = [
  { method: 'GET', path: '/blocks/preview/:userId', auth: 'user', run: (c) => preview(c.me.id, target(c.params.userId, c.me.id)) },
  { method: 'POST', path: '/blocks', auth: 'user', run: block },
  { method: 'DELETE', path: '/blocks/:userId', auth: 'user', run: (c) => { tx(() => run('DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?', c.me.id, c.params.userId)); } },
  { method: 'GET', path: '/me/blocks', auth: 'user', run: (c) => ({ items: all('SELECT blocked_id id FROM blocks WHERE blocker_id=? ORDER BY created_at DESC', c.me.id).map((b) => mini(b.id)) }) },
];
