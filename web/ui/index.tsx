'use client';
import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { IC, type IconName } from './icons.ts';
import { asset, fileSrc, useMe } from '@/lib/api.ts';
import { dec, fa } from '@shared/format.ts';
import type { Activity, PersonMini } from '@shared/contract.ts';
export type { IconName };
export const Icon = ({ n, c = '' }: { n: IconName; c?: string }) => <svg className={'ic ' + c} viewBox="0 0 24 24" aria-hidden dangerouslySetInnerHTML={{ __html: IC[n] }} />;
/** n سبز طبیعت، c اناری شهر */
export const tone = (a: Activity) => (a === 'hike' ? 'n' : 'c');
export const Btn = ({ k = 'pro', busy, children, disabled, ...p }: { k?: 'pro' | 'sec' | 'wh' | 'dg'; busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className={'btn ' + k} disabled={busy || disabled} aria-busy={busy} {...p}>{children}</button>;
export const LinkBtn = ({ href, k = 'pro', children }: { href: string; k?: 'pro' | 'sec' | 'wh'; children: ReactNode }) => <Link href={href} className={'btn ' + k}>{children}</Link>;
export function Avatar({ p, big }: { p: PersonMini | { name: string; photo: string | null }; big?: boolean }) {
  const [bad, setBad] = useState<string | null>(null); // بدون اینترنت، به‌جای عکسِ نیامده حرف اول
  return p.photo && bad !== p.photo ? <img className="av" src={fileSrc(p.photo)} alt="" onError={() => setBad(p.photo)} style={big ? { width: 88, height: 88 } : undefined} /> : <span className="av ltx" aria-hidden style={big ? { width: 88, height: 88, fontSize: 36 } : undefined}>{p.name[0]}</span>;
}
export const Stars = ({ value, onChange, small }: { value: number; onChange?: (n: number) => void; small?: boolean }) => <div className={'stars' + (small ? ' sm' : '')} style={{ direction: 'rtl' }}>{[1, 2, 3, 4, 5].map((i) => <button type="button" key={i} className={i <= value ? 'on' : ''} disabled={!onChange} onClick={() => onChange?.(i)} aria-label={`${fa(i)} ستاره`}><Icon n="star" /></button>)}</div>;
export const ratingText = (r: number | null) => (r == null ? 'هنوز امتیازی ندارد' : `${dec(Math.round(r * 10) / 10)} از ۵`);
/** بازگشت: اگر تاریخچه‌ای نبود، به نقشه */
export function useBack() { const r = useRouter(); return () => (window.history.length > 1 ? r.back() : r.replace('/')); }
export const BackBtn = ({ glass }: { glass?: boolean }) => { const b = useBack(); return <button type="button" className={'rd ' + (glass ? 'gl' : 'w')} onClick={b} aria-label="بازگشت"><Icon n="back" /></button>; };
export function Tabs() {
  const p = (usePathname() || '/').replace(/\/$/, '') || '/', { me } = useMe();
  return <nav className="tabs gl">{([['/', 'mapf', 'نقشه'], ['/plans', 'lst', 'برنامه‌ها'], ['/me', 'usf', 'پروفایل']] as const).map(([h, i, t]) => <Link key={h} href={h} replace className={p === h ? 'on' : ''}><Icon n={i} />{t}{h === '/me' && !!me?.unseen_news && <span className="bdg">{fa(me.unseen_news)}</span>}</Link>)}</nav>;
}
/** قاب هر صفحه: بدنهٔ لغزنده، نوار پایین اختیاری (cta) و دکمه‌های شناور بالا (float). bare یعنی بدون فاصلهٔ پیش‌فرض */
export const Screen = ({ children, cta, float, tabs, bare }: { children: ReactNode; cta?: ReactNode; float?: ReactNode; tabs?: boolean; bare?: boolean }) => <><div className="scr ent">{bare ? children : <div className="in">{children}</div>}</div>{float && <div className="hb">{float}</div>}{cta && <div className="cta">{cta}</div>}{tabs && <Tabs />}</>;
export const Top = ({ title, back = true, end }: { title?: string; back?: boolean; end?: ReactNode }) => <div className="top">{back ? <BackBtn /> : title ? <h1>{title}</h1> : <span />}{back && title && <h2 className="g" style={{ textAlign: 'center' }}>{title}</h2>}{end ?? (back ? <span style={{ width: 44 }} /> : null)}</div>;
export const Head = ({ t, note }: { t: string; note?: string }) => <div className="lh"><h2>{t}</h2>{note && <span className="fn">{note}</span>}</div>;
export const Seg = <T extends string | number>({ items, value, onChange, width }: { items: [T, string][]; value: T | null | undefined; onChange: (v: T) => void; width?: number }) => <div className="seg" style={{ width }}>{items.map(([v, t]) => <button type="button" key={v} className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>;
export const Chip = ({ on, tone: t, children, ...p }: { on?: boolean; tone?: 'n' | 'c' } & ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className={`chip ${t ? 'c' + t : ''} ${on ? 'on' : ''}`} aria-pressed={on} {...p}>{children}</button>;
export const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className={'tg' + (on ? ' on' : '')} onClick={() => onChange(!on)} />;
export const Msg = ({ children, icon = 'shield', ok }: { children: ReactNode; icon?: IconName; ok?: boolean }) => <div className={'msg' + (ok ? ' k' : '')}><Icon n={icon} /><span>{children}</span></div>;
export const Loading = () => <div aria-busy="true" aria-label="در حال گرفتن"><div className="sk" /><div className="sk" style={{ height: 160 }} /><div className="sk" /></div>;
export const Empty = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => <div className="bl"><h2>{title}</h2>{text && <p className="sub">{text}</p>}{children && <div style={{ marginTop: 16 }}>{children}</div>}</div>;
/** برگهٔ پایین. دکمهٔ برگشت گوشی آن را می‌بندد. بستن با کد فقط با closeSheet()؛ رفتن به صفحهٔ دیگر از داخل برگه فقط با router.replace */
export const closeSheet = () => { if (window.history.state?.sheet) window.history.back(); };
export function Sheet({ onClose, title, children }: { onClose: () => void; title?: string; children: ReactNode }) {
  const f = useRef(onClose); f.current = onClose; const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    window.history.pushState({ ...window.history.state, sheet: 1 }, '');
    const pop = () => f.current(), key = (e: KeyboardEvent) => e.key === 'Escape' && closeSheet();
    window.addEventListener('popstate', pop); window.addEventListener('keydown', key); box.current?.focus();
    return () => { window.removeEventListener('popstate', pop); window.removeEventListener('keydown', key); };
  }, []);
  // بیرون از بدنهٔ لغزندهٔ صفحه، تا همیشه تمام قاب را بگیرد
  return createPortal(<div className="ov" onClick={(e) => e.target === e.currentTarget && closeSheet()}><div className="sh" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box} style={{ outline: 0 }}><div className="gr" />{title && <h2>{title}</h2>}{children}</div></div>, document.getElementById('app')!);
}
let show: (t: string, href?: string) => void = () => {};
/** پیام کوتاه بالای صفحه */
/** اعلان کوتاه بالای صفحه. با href لمس‌شدنی است و همان صفحه را باز می‌کند. */
export const toast = (t: string, href?: string) => show(t, href);
export function Toaster() {
  const r = useRouter(), [t, set] = useState(''), [to, setTo] = useState<string | undefined>(), [on, setOn] = useState(false), h = useRef(0);
  show = (x, href) => { set(x); setTo(href); setOn(true); clearTimeout(h.current); h.current = window.setTimeout(() => setOn(false), href ? 5000 : 3200); };
  return <div id="toast" role="status" className={on ? 'on' : ''} style={on && to ? { pointerEvents: 'auto' } : undefined}>{to ? <button type="button" tabIndex={on ? 0 : -1} onClick={() => { setOn(false); r.push(to); }}>{t}</button> : t}</div>;
}
export const Logo = ({ size = 44 }: { size?: number }) => <img src={asset('/img/logo-mark.svg')} alt="بیا" width={size} height={size} />;
