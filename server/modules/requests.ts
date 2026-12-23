/** درخواست پیوستن: فرستادن، فهرست، قبول، رد و پس گرفتن (بخش ۴.۲) */
import { pendingForHost, planRow, type RequestRow } from '../core/access.ts';
import { now } from '../core/clock.ts';
import { get, run, tx } from '../core/db.ts';
import { Fail, type Route, type UserRow } from '../core/http.ts';
import { acceptRequest, closeRequest, createRequest } from '../core/lifecycle.ts';
import { hosted, viewOf, write } from './plans.ts';

/** درخواستی که جوابش با من است */
const forHost = (id: string, me: UserRow) => {
  const r = get<RequestRow>('SELECT * FROM requests WHERE id=?', id);
  if (!r || planRow(r.plan_id)?.host_id !== me.id) throw new Fail('not_found');
  return r;
};
export const routes: Route[] = [
  { method: 'POST', path: '/plans/:id/requests', auth: 'user', run({ params, body, me }) {
    const text = body?.text ?? ''; if (typeof text !== 'string') throw new Fail('bad_input', { field: 'text' }, 400);
    try { write(() => createRequest(params.id, me.id, text, 'request')); }
    /* تراکنش برگشته است؛ برخورد با سقف جدا ثبت می‌شود */
    catch (e: any) { if (e instanceof Fail && e.code === 'weekly_cap') tx(() => run("INSERT INTO cap_hits(user_id,cap,created_at) VALUES(?,'requests',?)", me.id, now())); throw e; }
    return viewOf(params.id, me);
  } },
  { method: 'GET', path: '/plans/:id/requests', auth: 'user', run: ({ params, me }) => ({ items: pendingForHost(hosted(params.id, me), me) }) },
  { method: 'POST', path: '/requests/:id/accept', auth: 'user', run({ params, me }) { const p = write(() => { const r = forHost(params.id, me); acceptRequest(r.id); return r.plan_id; }); return viewOf(p, me); } },
  { method: 'POST', path: '/requests/:id/reject', auth: 'user', run({ params, me }) { const p = write(() => { const r = forHost(params.id, me); closeRequest(r.id, 'rejected'); return r.plan_id; }); return viewOf(p, me); } },
  { method: 'POST', path: '/requests/:id/withdraw', auth: 'user', run({ params, me }) {
    const p = write(() => {
      const r = get<RequestRow>('SELECT * FROM requests WHERE id=? AND user_id=?', params.id, me.id); if (!r) throw new Fail('not_found');
      closeRequest(r.id, 'withdrawn'); return r.plan_id;
    });
    return viewOf(p, me);
  } },
];
