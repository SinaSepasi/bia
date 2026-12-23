import type { Id, MessageView, ThreadKind, ThreadView } from '@shared/contract.ts';
import { ApiFail, api, changed } from '@/lib/api.ts';
import { cacheGet, cachePut, outbox, type Unsent } from '@/lib/offline.ts';
export const threadPath = (k: ThreadKind, id: Id) => `/${k}s/${id}/messages`;
/** جواب قطعی سرور: دوباره فرستادن همین متن فایده ندارد */
const FINAL = new Set(['phone_in_text', 'message_cap', 'read_only', 'closed', 'not_found', 'forbidden', 'bad_input']);
const going = new Set<string>();
const newId = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** یک پیام را یک بار می‌فرستد. بار دوم با همان client_id است و سرور همان ردیف را برمی‌گرداند. خطای قطعی را برمی‌گرداند، وگرنه null. */
async function go(m: Unsent): Promise<ApiFail | null> {
  if (going.has(m.client_id)) return null;
  going.add(m.client_id);
  const c = new AbortController(), cut = setTimeout(() => c.abort(), 15000), path = threadPath(m.kind, m.id);
  try {
    await outbox.put({ ...m, state: 'sending', refused: undefined });
    const r = await api<MessageView>('POST', path, { body: m.body, client_id: m.client_id }, c.signal);
    await outbox.sent(m.client_id, r.at);
    const t = await cacheGet<ThreadView>(path);
    if (t && !t.data.messages.some((x) => x.id === r.id)) await cachePut(path, { ...t.data, messages: [...t.data.messages, r] });
    changed(); return null;
  } catch (e) {
    const code = e instanceof ApiFail ? e.code : 'offline', final = FINAL.has(code);
    if (code === 'unauthorized') return e as ApiFail;
    await outbox.put({ ...m, state: 'failed', refused: final ? code : undefined });
    changed(); return final ? (e as ApiFail) : null;
  } finally { clearTimeout(cut); going.delete(m.client_id); }
}
/** پیام تازه. اگر سرور متن را نپذیرد، پیام در صف نمی‌ماند و خطا برمی‌گردد تا متن اصلاح شود. */
export async function sendNew(kind: ThreadKind, id: Id, body: string): Promise<ApiFail | null> {
  const m: Unsent = { client_id: newId(), kind, id, body, at: Math.floor(Date.now() / 1000), state: 'sending' };
  const e = await go(m); if (e) await outbox.drop(m.client_id); return e;
}
export const resend = (m: Unsent) => go(m);
