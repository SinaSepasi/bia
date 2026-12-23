import { get, run } from './db.ts';
import { now } from './clock.ts';
import type { EventType } from '../../shared/contract.ts';
const waiting = new Map<string, Set<() => void>>();
/** یک ردیف خبر می‌گذارد و گوشی منتظر را بیدار می‌کند. title هیچ‌وقت ساعت، محل یا متن پیام ندارد. */
export function emit(userId: string, type: EventType, o: { plan?: string | null; ref?: string | null; title?: string | null } = {}) {
  run('INSERT INTO events(user_id,type,plan_id,ref_id,title,created_at) VALUES(?,?,?,?,?,?)', userId, type, o.plan ?? null, o.ref ?? null, o.title ?? null, now());
  setImmediate(() => { for (const f of waiting.get(userId) ?? []) f(); });
}
/** تا آمدن خبر یا پایان مهلت صبر می‌کند */
export function waitFor(userId: string, ms: number, onClose: (f: () => void) => void) {
  return new Promise<void>((ok) => {
    const set = waiting.get(userId) ?? new Set(); waiting.set(userId, set);
    const done = () => { clearTimeout(t); set.delete(done); if (!set.size) waiting.delete(userId); ok(); };
    const t = setTimeout(done, ms); set.add(done); onClose(done);
  });
}
export const lastEvent = (userId: string) => get<{ m: number | null }>('SELECT max(id) m FROM events WHERE user_id=?', userId)?.m ?? 0;
