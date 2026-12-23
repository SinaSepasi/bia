'use client';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { PlanCard, PlanView } from '@shared/contract.ts';
import { PART } from '@shared/rules.ts';
import { placeOf } from '@shared/places.ts';
import { dayText, fa, hm } from '@shared/format.ts';
import { API, type ApiFail, asset, changed, fileSrc } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Icon, Sheet as BaseSheet, toast } from '@/ui/index.tsx';
import { RouteThumb } from '@/features/map/RouteThumb.tsx';

/** عکس واقعی خود مقصد؛ برای بقیه، نقشهٔ مسیر کشیده می‌شود */
const PHOTO: Record<string, string> = { darakeh: '/img/g-darakeh.jpg', kolakchal: '/img/g-shelter.jpg' };
export const placePhoto = (id: string) => (PHOTO[id] ? asset(PHOTO[id]) : null);
export const placeName = (id: string) => placeOf(id)?.name ?? '';
export const bg = (u: string) => ({ backgroundImage: `url("${u}")` });

export const Thumb = ({ placeId }: { placeId: string }) => { const u = placePhoto(placeId); return <span className="th" style={u ? bg(u) : undefined} aria-hidden>{!u && <RouteThumb placeId={placeId} />}</span>; };
/** «پنجشنبه، ساعت ۷:۰۰» برای عضو و «پنجشنبه، صبح زود» برای بقیه */
export const whenText = (p: PlanCard & Partial<Pick<PlanView, 'private'>>) => `${dayText(p.day)}، ${p.private ? `ساعت ${hm(p.private.starts_at)}` : PART[p.part]}`;
export const seats = (p: PlanCard) => (p.left < 1 ? 'ظرفیت پر است' : `${fa(p.left)} جای خالی`);
export function PlanRow({ p, note, replace }: { p: PlanCard & Partial<Pick<PlanView, 'private'>>; note?: ReactNode; replace?: boolean }) {
  return <Link className="row" href={`/plan/?id=${p.id}`} replace={replace}><Thumb placeId={p.place_id} /><span className="g"><h3>{p.title}</h3><span className="sub" style={{ display: 'block' }}>{whenText(p)}</span><span className="fn">{note ?? `${p.host.name}، ${seats(p)}${p.women_only ? '، فقط خانم‌ها' : ''}`}</span></span><Icon n="chev" c="chv" /></Link>;
}
/** فرستادن یک کار: دکمه قفل می‌شود، خطا فارسی نشان داده می‌شود و صفحه تازه می‌شود */
export function useAct() {
  const [busy, set] = useState('');
  const run = async (key: string, fn: () => Promise<unknown>, done?: string, own: Record<string, string> = {}) => {
    if (busy) return false;
    set(key);
    try { await fn(); if (done) toast(done); return true; } catch (e) { toast(own[(e as ApiFail).code] ?? errorText(e)); return false; } finally { set(''); changed(); }
  };
  return { busy, run };
}
/** نشانی ورود که بعدش به همین‌جا برمی‌گردد */
export function useLoginHref() {
  const path = usePathname() || '/', q = useSearchParams().toString();
  return `/login/?next=${encodeURIComponent((path.endsWith('/') ? path : path + '/') + (q ? '?' + q : ''))}`;
}
export async function sharePlan(p: PlanCard) {
  const root = process.env.NODE_ENV === 'development' || !/^https?:/.test(API) ? location.origin + asset('') : API;
  const url = `${root}/plan/?id=${p.id}`, title = p.title, text = `${p.title}، ${dayText(p.day)}، ${PART[p.part]}`;
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast('لینک برنامه کپی شد'); } catch { toast('لینک کپی نشد. دوباره امتحان کنید.'); }
}
/** عکس پیش از فرستادن در گوشی کوچک می‌شود */
export async function shrink(f: File): Promise<Blob> {
  try {
    const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height);
    return (await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85))) ?? f;
  } catch { return f; }
}
export const Photos = ({ urls }: { urls: string[] }) => <div className="ph">{urls.map((u) => <i key={u} role="img" aria-label="عکس مسیر" style={bg(fileSrc(u))} />)}</div>;
/** ساعت اعشاری به متن: ۷٫۵ ← ۷:۳۰ */
export const hh = (h: number) => { const m = Math.round(h * 60); return fa(`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`); };
/** برگه بیرون از بدنهٔ لغزنده باز می‌شود تا زیر نوار پایین نماند و با صفحه نلغزد */
export const Sheet = (p: ComponentProps<typeof BaseSheet>) => createPortal(<BaseSheet {...p} />, document.getElementById('app')!);
export const Fade = ({ children }: { children: ReactNode }) => <div className="ent">{children}</div>;
