/** همراه‌های من. رد شدن هیچ‌وقت به فرستنده گفته نمی‌شود: برای او همان «فرستاده‌شده» می‌ماند. */
import { all, get, newId, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { emit } from '../core/events.ts';
import { Fail, type Route, type UserRow } from '../core/http.ts';
import { blocked, mini, planRow, titleOf } from '../core/access.ts';
import type { CompanionView, UserView } from '../../shared/contract.ts';

interface Row { id: string; user_a: string; user_b: string; a_yes_at: number | null; b_yes_at: number | null; a_no_at: number | null; b_no_at: number | null }
export const rowOf = (x: string, y: string) => get<Row>('SELECT * FROM companions WHERE user_a=? AND user_b=?', x < y ? x : y, x < y ? y : x);
const side = (r: Row, me: string) => (r.user_a === me ? { my: 'a', their: 'b', myYes: r.a_yes_at, myNo: r.a_no_at, theirYes: r.b_yes_at, theirNo: r.b_no_at } : { my: 'b', their: 'a', myYes: r.b_yes_at, myNo: r.b_no_at, theirYes: r.a_yes_at, theirNo: r.a_no_at });
const lastTogether = (x: string, y: string) => get<{ id: string; at: number }>(`SELECT p.id, p.starts_at at FROM attended a JOIN attended b ON b.plan_id=a.plan_id JOIN plans p ON p.id=a.plan_id
  WHERE a.user_id=? AND b.user_id=? ORDER BY p.starts_at DESC LIMIT 1`, x, y);
const alive = (id: string) => get<UserRow>('SELECT * FROM users WHERE id=? AND closed_at IS NULL', id);
/** حالت همراهی از چشم me */
export function pairState(me: string, other: string): { state: UserView['companion']; id: string | null } {
  if (me === other || blocked(me, other)) return { state: 'none', id: null };
  const r = rowOf(me, other), s = r && side(r, me);
  if (s?.myYes && s.theirYes) return { state: 'yes', id: r!.id };
  if (s?.myYes) return { state: 'sent', id: r!.id };
  if (s?.theirYes && !s.myNo) return { state: 'received', id: r!.id };
  return { state: lastTogether(me, other) ? 'can_add' : 'none', id: null };
}

export function companionsOf(me: UserRow): CompanionView[] {
  const ids = new Set(all<{ u: string }>('SELECT CASE WHEN user_a=? THEN user_b ELSE user_a END u FROM companions WHERE user_a=? OR user_b=?', me.id, me.id, me.id).map((x) => x.u));
  for (const x of all<{ u: string }>(`SELECT DISTINCT b.user_id u FROM attended a JOIN attended b ON b.plan_id=a.plan_id AND b.user_id<>a.user_id WHERE a.user_id=?`, me.id)) ids.add(x.u);
  const mine: number[] = JSON.parse(me.free_days), out: CompanionView[] = [];
  for (const id of ids) {
    const u = alive(id); if (!u) continue;
    const p = pairState(me.id, id); if (p.state === 'none') continue;
    if (p.state === 'can_add') {
      /* کنار گذاشته یا رد کرده‌ام، یا یک و دو ستاره داده‌ام: پیشنهاد نمی‌شود */
      const r = rowOf(me.id, id); if (r && side(r, me.id).myNo) continue;
      if (get('SELECT 1 FROM ratings WHERE rater_id=? AND ratee_id=? AND stars<=2', me.id, id)) continue;
    }
    const last = lastTogether(me.id, id);
    out.push({ id: p.id, person: mini(id, me), state: p.state === 'can_add' ? 'suggest' : p.state, last_plan: last ? titleOf(planRow(last.id)!) : null, last_plan_at: last?.at ?? null,
      common_days: p.state === 'yes' ? (JSON.parse(u.free_days) as number[]).filter((d) => mine.includes(d)) : [] });
  }
  const order = { received: 0, yes: 1, sent: 2, suggest: 3 };
  return out.sort((a, b) => order[a.state] - order[b.state] || (b.last_plan_at ?? 0) - (a.last_plan_at ?? 0));
}

export const routes: Route[] = [
  { method: 'GET', path: '/me/companions', auth: 'user', run: ({ me }) => ({ items: companionsOf(me) }) },
  { method: 'PUT', path: '/me/companions/:userId', auth: 'user', run({ me, params: { userId } }) {
    return tx(() => {
      if (userId === me.id) throw new Fail('bad_input', undefined, 400);
      if (!alive(userId) || blocked(me.id, userId)) throw new Fail('not_found');
      let r = rowOf(me.id, userId);
      if (!r) {
        /* تریگر companion_new کسی را که با هم حاضر نبوده‌اند با never_met برمی‌گرداند */
        run('INSERT INTO companions(id,user_a,user_b) VALUES(?,?,?)', newId(), me.id < userId ? me.id : userId, me.id < userId ? userId : me.id);
        r = rowOf(me.id, userId)!;
      }
      const s = side(r, me.id);
      if (!s.myYes) {
        run(`UPDATE companions SET ${s.my}_yes_at=?,${s.my}_no_at=NULL WHERE id=?`, now(), r.id);
        const type = s.theirYes ? 'companion_accepted' : 'companion_request';
        /* کسی که رد کرده دیگر خبر نمی‌گیرد؛ پس گرفتن و دوباره فرستادن هم در یک روز خبر دوباره نمی‌سازد */
        if (s.theirYes || (!s.theirNo && !get('SELECT 1 FROM events WHERE user_id=? AND type=? AND ref_id=? AND created_at>?', userId, type, r.id, now() - 86400)))
          emit(userId, type, { ref: r.id, title: me.first_name });
      }
      const p = pairState(me.id, userId); return { state: p.state, id: p.id };
    });
  } },
  { method: 'DELETE', path: '/me/companions/:userId', auth: 'user', run({ me, params: { userId } }) {
    tx(() => {
      const r = rowOf(me.id, userId), s = r && side(r, me.id); if (!s?.myYes) return;
      if (s.theirYes) run(`UPDATE companions SET a_yes_at=NULL,b_yes_at=NULL,${s.my}_no_at=? WHERE id=?`, now(), r!.id);
      else run(`UPDATE companions SET ${s.my}_yes_at=NULL WHERE id=?`, r!.id);
    });
  } },
  { method: 'POST', path: '/me/companions/:userId/decline', auth: 'user', run({ me, params: { userId } }) {
    tx(() => {
      const r = rowOf(me.id, userId), s = r && side(r, me.id);
      if (!s?.theirYes || s.myYes) throw new Fail('not_found');
      run(`UPDATE companions SET ${s.my}_no_at=? WHERE id=?`, now(), r!.id);
    });
  } },
];
