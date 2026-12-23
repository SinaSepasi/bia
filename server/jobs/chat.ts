import { rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DATA, all, run, tx } from '../core/db.ts';
import { emit } from '../core/events.ts';
import { memberIds, newsTitle, type PlanRow } from '../core/access.ts';
import { DAY } from '../../shared/rules.ts';

/** ردیف را برداشته‌شده می‌کند و بعد از ثبت، فایل را پاک می‌کند */
export function dropMedia(rows: { id: string; file: string }[], now: number) {
  if (!rows.length) return;
  tx(() => { for (const m of rows) run('UPDATE media SET removed_at=? WHERE id=?', now, m.id); });
  for (const m of rows) rmSync(join(DATA, 'media', basename(m.file)), { force: true });
}
/** هر دقیقه یک بار صدا زده می‌شود و باید عقب‌مانده‌ها را هم انجام دهد. */
export function tick(now: number) {
  tx(() => {
    for (const p of all<PlanRow>('SELECT * FROM plans WHERE chat_notice_at IS NULL AND chat_purged_at IS NULL AND coalesce(ended_at,cancelled_at)<=?', now - 27 * DAY)) {
      run('UPDATE plans SET chat_notice_at=? WHERE id=?', now, p.id);
      const people = memberIds(p.id);
      if (p.ended_at && people.length > 1) for (const u of people) emit(u, 'chat_purge_notice', { plan: p.id, title: newsTitle(p) });
    }
  });
  /* گزارش باز دربارهٔ هر کسی که در برنامه بوده، حتی اگر همراهی‌اش با مسدودی قطع شده باشد، پاک شدن را عقب می‌اندازد */
  const due = all<{ id: string }>(`SELECT p.id FROM plans p WHERE p.chat_purged_at IS NULL AND coalesce(p.ended_at,p.cancelled_at)<=? AND p.chat_notice_at<=?
    AND NOT EXISTS(SELECT 1 FROM reports t WHERE t.status='open' AND (t.about_id=p.host_id OR EXISTS(SELECT 1 FROM requests r WHERE r.plan_id=p.id AND r.user_id=t.about_id)))`, now - 30 * DAY, now - 3 * DAY);
  for (const { id } of due) {
    dropMedia(all("SELECT id,file FROM media WHERE plan_id=? AND removed_at IS NULL AND kind IN('photo','story')", id), now);
    tx(() => {
      run('DELETE FROM messages WHERE plan_id=?', id);
      run('DELETE FROM thread_seen WHERE thread=?', `plan:${id}`);
      run('UPDATE plans SET chat_purged_at=? WHERE id=?', now, id);
    });
  }
}
