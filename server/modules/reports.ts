import { Fail, type Ctx, type Route } from '../core/http.ts';
import { all, get, newId, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { emit } from '../core/events.ts';
import { mini, newsTitle, type PlanRow } from '../core/access.ts';
import { blockUser } from './blocks.ts';
import { HOUR } from '../../shared/rules.ts';
import type { ReportReason, ReportView } from '../../shared/contract.ts';

const REASONS: ReportReason[] = ['harassment', 'dangerous', 'fake', 'no_show', 'other'];
const serious = (r: string) => r === 'harassment' || r === 'dangerous';
const view = (r: any): ReportView => ({ id: r.id, about: mini(r.about_id).name, reason: r.reason, status: r.status, at: r.created_at });

/** برنامه‌هایی که هر دو در آن بوده‌اند یا یکی به دیگری درخواست داده است */
const sharedPlans = (a: string, b: string) => all<{ id: string }>(
  `SELECT p.id FROM plans p JOIN requests r ON r.plan_id=p.id WHERE (p.host_id=? AND r.user_id=?) OR (p.host_id=? AND r.user_id=?)
   UNION SELECT x.plan_id FROM requests x JOIN requests y ON y.plan_id=x.plan_id WHERE x.user_id=? AND y.user_id=?
     AND x.status IN('accepted','left','removed','closed') AND y.status IN('accepted','left','removed','closed')`, a, b, b, a, a, b).map((x) => x.id);
const reporters = (about: string) => get<{ n: number }>('SELECT reporters n FROM limited WHERE user_id=?', about)?.n ?? 0;

function report(c: Ctx): ReportView {
  const { user_id: about, plan_id = null, reason } = c.body ?? {}, me = c.me.id, body = String(c.body?.body ?? '').trim();
  if (typeof about !== 'string' || about === me || !REASONS.includes(reason) || body.length > 1000 || (reason === 'other' && !body)) throw new Fail('bad_input');
  const plans = sharedPlans(me, about);
  if (!plans.length && !get('SELECT 1 FROM companions WHERE user_a=? AND user_b=?', ...[me, about].sort())) throw new Fail('not_found');
  if (plan_id !== null && !plans.includes(plan_id)) throw new Fail('bad_input');
  return tx(() => {
    const t = now(), due = t + (serious(reason) ? 24 : 72) * HOUR, before = reporters(about);
    const old = get("SELECT * FROM reports WHERE reporter_id=? AND about_id=? AND status='open'", me, about);
    const id: string = old?.id ?? newId();
    /* چند گزارش باز از یک نفر دربارهٔ همان فرد یکی است: توضیح اضافه می‌شود و دلیل جدی‌تر می‌ماند */
    if (old) run('UPDATE reports SET reason=?,body=?,plan_id=coalesce(plan_id,?),due_at=min(due_at,?) WHERE id=?',
      serious(old.reason) && !serious(reason) ? old.reason : reason, [old.body, body].filter((x, i, l) => x && l.indexOf(x) === i).join('\n').slice(0, 4000), plan_id, due, id);
    else run('INSERT INTO reports(id,reporter_id,about_id,plan_id,reason,body,created_at,due_at) VALUES(?,?,?,?,?,?,?,?)', id, me, about, plan_id, reason, body, t, due);
    if (c.body.block === true) blockUser(me, about);
    /* با دومین گزارش‌دهندهٔ متفاوت، همراه‌های برنامه‌های پیش رو باخبر می‌شوند؛ بدون نام و دلیل */
    if (before < 2 && reporters(about) >= 2)
      for (const p of all<PlanRow>('SELECT * FROM plans WHERE host_id=? AND starts_at>? AND cancelled_at IS NULL AND ended_at IS NULL', about, t))
        for (const m of all("SELECT user_id FROM requests WHERE plan_id=? AND status='accepted'", p.id)) emit(m.user_id, 'report_notice', { plan: p.id, title: newsTitle(p) });
    return view(get('SELECT * FROM reports WHERE id=?', id));
  });
}
export const routes: Route[] = [
  { method: 'POST', path: '/reports', auth: 'user', run: report },
  { method: 'GET', path: '/me/reports', auth: 'user', run: (c) => ({ items: all('SELECT * FROM reports WHERE reporter_id=? ORDER BY created_at DESC', c.me.id).map(view) }) },
];
