/** کارهای زمان‌دار برنامه و درخواست (بخش ۳.۴). عقب‌مانده‌ها را هم انجام می‌دهد. */
import { DAY } from '../../shared/rules.ts';
import { newsTitle, planRow, type PlanRow, type RequestRow } from '../core/access.ts';
import { all, run, tx } from '../core/db.ts';
import { emit } from '../core/events.ts';
import { cancelPlan, endPlan, sweep } from '../core/lifecycle.ts';

/** خطای یک ردیف جلوی بقیه را نمی‌گیرد */
const each = <T extends { id: string }>(rows: T[], fn: (r: T) => void) => { for (const r of rows) try { tx(() => fn(r)); } catch (e) { console.error('job plans', r.id, e); } };
export function tick(now: number) {
  sweep(now);
  /* وسط مهلت، یک بار */
  each(all<RequestRow>("SELECT * FROM requests WHERE status='pending' AND reminded_at IS NULL AND remind_at<=? AND expires_at>?", now, now), (r) => {
    const p = planRow(r.plan_id)!;
    run('UPDATE requests SET reminded_at=? WHERE id=?', now, r.id);
    emit(p.host_id, 'request_reminder', { plan: p.id, ref: r.id, title: newsTitle(p) });
  });
  /* رویدادی که تا ساعت حرکت تأیید نشده */
  each(all<PlanRow>('SELECT * FROM plans WHERE published_at IS NULL AND cancelled_at IS NULL AND starts_at<=?', now), (p) => {
    cancelPlan(p.id, 'operator');
    /* برای برگزارکننده همین یک خبر کافی است */
    run("DELETE FROM events WHERE user_id=? AND plan_id=? AND type='plan_cancelled'", p.host_id, p.id);
    emit(p.host_id, 'plan_auto_closed', { plan: p.id, title: newsTitle(p) });
  });
  /* افزایش ظرفیتی که تا ساعت حرکت تأیید نشده دیگر موضوعی ندارد */
  each(all<PlanRow>('SELECT * FROM plans WHERE published_at IS NOT NULL AND (wanted_capacity IS NOT NULL OR review IS NOT NULL) AND starts_at<=?', now), (p) => {
    run('UPDATE plans SET wanted_capacity=NULL,review=NULL,review_note=NULL,review_due_at=NULL,auto_accept=CASE WHEN capacity>10 THEN auto_accept ELSE 0 END WHERE id=?', p.id);
  });
  const open = 'published_at IS NOT NULL AND cancelled_at IS NULL AND ended_at IS NULL';
  each(all<PlanRow>(`SELECT * FROM plans WHERE ${open} AND ends_at<=?`, now - DAY), (p) => endPlan(p.id, 'auto'));
  /* یادآوری «تمام شد» بعد از ساعت برگشت، یک بار */
  each(all<PlanRow>(`SELECT * FROM plans p WHERE ${open} AND ends_at<=? AND NOT EXISTS(SELECT 1 FROM events e WHERE e.plan_id=p.id AND e.user_id=p.host_id AND e.type='plan_end_reminder' AND e.created_at>=p.ends_at)`, now), (p) => {
    emit(p.host_id, 'plan_end_reminder', { plan: p.id, title: newsTitle(p) });
  });
}
