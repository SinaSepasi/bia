import { all, tx } from '../core/db.ts';
import { emit } from '../core/events.ts';
import { planRow, newsTitle } from '../core/access.ts';
import { settle } from '../modules/noshows.ts';
import { dropMedia } from './chat.ts';

/** هر دقیقه یک بار صدا زده می‌شود و باید عقب‌مانده‌ها را هم انجام دهد. */
export function tick(now: number) {
  tx(() => { for (const n of all("SELECT * FROM no_shows WHERE status='open' AND answer_by<=?", now)) settle(n, 'confirmed', true); });
  /* امتیاز یک‌طرفه سه روز بعد از پایان دیده می‌شود؛ هر نفر برای هر برنامه یک خبر می‌گیرد */
  tx(() => {
    for (const r of all<{ plan_id: string; ratee_id: string }>(`SELECT DISTINCT d.plan_id,d.ratee_id FROM ratings_due d JOIN plans p ON p.id=d.plan_id
      WHERE d.reveal_at=p.ended_at+259200 AND d.reveal_at<=? AND NOT EXISTS(SELECT 1 FROM events e
        WHERE e.user_id=d.ratee_id AND e.type='rating_visible' AND e.plan_id=d.plan_id AND e.created_at>=d.reveal_at)`, now))
      emit(r.ratee_id, 'rating_visible', { plan: r.plan_id, title: newsTitle(planRow(r.plan_id)!) });
  });
  dropMedia(all(`SELECT m.id,m.file FROM media m JOIN plans p ON p.id=m.plan_id WHERE m.kind='route' AND m.removed_at IS NULL AND (p.ended_at IS NOT NULL OR p.cancelled_at IS NOT NULL)
    UNION ALL SELECT id,file FROM media_window WHERE kind='story' AND (CASE audience WHEN 'members' THEN members_until ELSE all_until END)<=?`, now), now);
}
