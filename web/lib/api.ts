'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ApiError, ErrorCode, Me } from '@shared/contract.ts';
import { cacheGet, cachePut, clearCache } from './offline.ts';
export const BASE = process.env.NEXT_PUBLIC_BASE || '';
/** نشانی فایل‌های ثابت پوشهٔ public */
export const asset = (p: string) => BASE + p;
const dev = process.env.NODE_ENV === 'development';
export const API = process.env.NEXT_PUBLIC_API || (dev ? 'http://localhost:4100' : BASE);
const url = (p: string) => (dev && typeof window !== 'undefined' && localStorage.getItem('bia.api') || API) + '/api/v1' + p;
/** نشانی عکسی که سرور داده است */
export const fileSrc = (u: string) => (/^(data|blob|https?):/.test(u) ? u : (dev && typeof window !== 'undefined' && localStorage.getItem('bia.api') || API) + u);
export class ApiFail extends Error { code: ErrorCode | 'offline'; detail: Record<string, any>; status: number; constructor(code: ErrorCode | 'offline', detail: Record<string, any> = {}, status = 0) { super(code); this.code = code; this.detail = detail; this.status = status; } }

/* ورود */
let me: Me | null = null, ready = false; const subs = new Set<() => void>();
const ping = () => { snap = { me, ready }; subs.forEach((f) => f()); };
let snap: { me: Me | null; ready: boolean } = { me, ready };
export const token = () => (typeof window === 'undefined' ? null : localStorage.getItem('bia.token'));
export const setMe = (m: Me | null) => { me = m; ready = true; ping(); };
export const signIn = (t: string, m: Me) => { localStorage.setItem('bia.token', t); setMe(m); };
export const signOut = async () => { try { await api('POST', '/auth/logout'); } catch {} localStorage.removeItem('bia.token'); await clearCache(); setMe(null); };
const empty = { me: null, ready: false };
/** کاربر واردشده؛ ready یعنی وضعیت ورود معلوم شده است */
export const useMe = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => snap, () => empty);
export async function refreshMe() {
  if (!token()) return setMe(null);
  try { const m = await api<Me>('GET', '/me'); void cachePut('/me', m); setMe(m); } catch (e) { if ((e as ApiFail).code === 'offline') { const c = await cacheGet<Me>('/me'); return setMe(c?.data ?? null); } if (!ready) setMe(null); }
}
export async function api<T = any>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const t = token(), h: Record<string, string> = {}, blob = typeof Blob !== 'undefined' && body instanceof Blob;
  if (t) h.authorization = 'Bearer ' + t; if (body !== undefined) h['content-type'] = blob ? (body as Blob).type || 'application/octet-stream' : 'application/json';
  let r: Response;
  try { r = await fetch(url(path), { method, headers: h, body: body === undefined ? undefined : blob ? (body as Blob) : JSON.stringify(body), signal, cache: 'no-store' }); }
  catch (e) { if ((e as Error).name === 'AbortError') throw e; throw new ApiFail('offline'); }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j as T;
  const e = j as ApiError;
  if (r.status === 401 && t && path !== '/auth/enter') { localStorage.removeItem('bia.token'); void clearCache(); setMe(null); }
  throw new ApiFail(e.error || 'server', e.detail as Record<string, any>, r.status);
}
/* تازه شدن: lib/updates با هر خبر changed() را صدا می‌زند و همهٔ useGetهای باز دوباره می‌گیرند */
const live = new Set<() => void>();
export const changed = () => live.forEach((f) => f());
/** گرفتن داده با نسخهٔ ذخیره‌شده برای بدون اینترنت. path=null یعنی فعلاً نگیر. savedAt فقط وقتی پر است که داده قدیمی باشد. */
export function useGet<T>(path: string | null) {
  const [s, set] = useState<{ data: T | null; error: ApiFail | null; loading: boolean; savedAt: number | null }>({ data: null, error: null, loading: true, savedAt: null });
  const n = useRef(0);
  const load = useCallback(async () => {
    if (!path) return; const k = ++n.current;
    try { const d = await api<T>('GET', path); if (k !== n.current) return; void cachePut(path, d); set({ data: d, error: null, loading: false, savedAt: null }); }
    catch (e) { if (k !== n.current) return; const f = e as ApiFail; const c = f.code === 'offline' ? await cacheGet<T>(path) : null; set((o) => (c ? { data: c.data, error: null, loading: false, savedAt: c.at } : { data: f.code === 'offline' ? o.data : null, error: f, loading: false, savedAt: null })); }
  }, [path]);
  useEffect(() => { set({ data: null, error: null, loading: !!path, savedAt: null }); void load(); live.add(load); return () => { live.delete(load); n.current++; }; }, [load, path]);
  return { ...s, reload: load, setData: (d: T) => set({ data: d, error: null, loading: false, savedAt: null }) };
}
