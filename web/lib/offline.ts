/** حافظهٔ گوشی برای وقت بی‌اینترنتی (IndexedDB): آخرین جواب هر نشانی و پیام‌هایی که هنوز نرفته‌اند. هیچ تابعی خطا نمی‌دهد. */
import type { Id, ThreadKind } from '@shared/contract.ts';
const DAY = 86400, now = () => Math.floor(Date.now() / 1000);
const wrap = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db: Promise<IDBDatabase> | null = null;
const open = () => (db ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('bia', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('get'); r.result.createObjectStore('outbox', { keyPath: 'client_id' }); };
  r.onsuccess = () => {
    const d = r.result; d.onversionchange = () => { d.close(); db = null; }; d.onclose = () => { db = null; };
    /* گفت‌وگوی گروه روی سرور ۳۰ روز می‌ماند؛ نسخهٔ گوشی هم بیشتر نمی‌ماند */
    const c = d.transaction('get', 'readwrite').objectStore('get').openCursor();
    c.onsuccess = () => { const x = c.result; if (!x) return; if (x.value.at < now() - 30 * DAY) x.delete(); x.continue(); };
    ok(d);
  };
  r.onerror = () => { db = null; no(r.error); };
}));
async function store<T>(name: 'get' | 'outbox', mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  if (typeof indexedDB === 'undefined') return undefined;
  try { return await wrap(f((await open()).transaction(name, mode).objectStore(name))); } catch { return undefined; }
}
const signedIn = () => { try { return !!localStorage.getItem('bia.token'); } catch { return false; } };

/** at: ثانیهٔ UTC، ساعت آخرین به‌روزرسانی */
export async function cacheGet<T>(key: string): Promise<{ data: T; at: number } | null> { return (await store<{ data: T; at: number }>('get', 'readonly', (s) => s.get(key))) ?? null; }
/** جوابی که بعد از خروج می‌رسد نگه داشته نمی‌شود */
export async function cachePut(key: string, data: unknown): Promise<void> { if (signedIn()) await store('get', 'readwrite', (s) => s.put({ data, at: now() }, key)); }
/** وقتی دسترسی به چیزی از دست رفته است */
export async function cacheDrop(key: string): Promise<void> { await store('get', 'readwrite', (s) => s.delete(key)); }
export async function clearCache(): Promise<void> { set([]); await store('get', 'readwrite', (s) => s.clear()); await store('outbox', 'readwrite', (s) => s.clear()); }

/* پیام‌های نرفته: با client_id و متنشان می‌مانند تا خود کاربر دوباره بفرستد. sent یعنی رفته و فقط تا رسیدن نسخهٔ سرور نشان داده می‌شود. */
export interface Unsent { client_id: string; kind: ThreadKind; id: Id; body: string; at: number; state: 'sending' | 'failed' | 'sent'; refused?: string }
let list: Unsent[] = [], loaded = false; const subs = new Set<() => void>();
const set = (l: Unsent[]) => { list = l; subs.forEach((f) => f()); };
export const outbox = {
  all: () => list,
  subscribe(f: () => void) {
    subs.add(f);
    /* پیامی که وسط فرستادن، صفحه‌اش بسته شده هم «فرستاده نشد» است */
    if (!loaded) { loaded = true; void store<Unsent[]>('outbox', 'readonly', (s) => s.getAll()).then((l) => { const have = new Set(list.map((x) => x.client_id)); const old = (l ?? []).filter((x) => !have.has(x.client_id)).map((x): Unsent => ({ ...x, state: 'failed' })); if (old.length) set([...old, ...list].sort((a, b) => a.at - b.at)); }); }
    return () => void subs.delete(f);
  },
  async put(m: Unsent) { set(list.some((x) => x.client_id === m.client_id) ? list.map((x) => (x.client_id === m.client_id ? m : x)) : [...list, m]); await store('outbox', 'readwrite', (s) => s.put(m)); },
  /** پیام روی سرور ثبت شد */
  async sent(client_id: string, at: number) { set(list.map((x) => (x.client_id === client_id ? { ...x, at, state: 'sent' } : x))); await store('outbox', 'readwrite', (s) => s.delete(client_id)); },
  async drop(client_id: string) { if (list.some((x) => x.client_id === client_id)) set(list.filter((x) => x.client_id !== client_id)); await store('outbox', 'readwrite', (s) => s.delete(client_id)); },
};
