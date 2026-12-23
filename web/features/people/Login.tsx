'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { EnterResult, Gender, Me } from '@shared/contract.ts';
import { toEn } from '@shared/rules.ts';
import { api, signIn, useMe, type ApiFail } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Btn, Icon, Screen, Seg, Top } from '@/ui/index.tsx';
import { dropLocal, isEmpty, isReady, markSeen, missingFrom, readLocal, safeNext } from './profile.ts';
/* تا وقتی کاربر شرایط را می‌خواند و برمی‌گردد، نوشته‌هایش بماند. فقط در حافظهٔ همین صفحه است. */
const BLANK = { code: '', fresh: false, name: '', year: '', gender: null as Gender | null, ok: false };
let draft = BLANK;
export function Login() {
  const r = useRouter(), next = safeNext(useSearchParams().get('next')), { me, ready } = useMe();
  const [f, setF] = useState(draft), [busy, setBusy] = useState(false), [err, setErr] = useState(''), mine = useRef(false);
  const set = (p: Partial<typeof BLANK>) => { draft = { ...draft, ...p }; setF(draft); setErr(''); };
  useEffect(() => { if (ready && me && !mine.current) r.replace(next ?? '/'); }, [ready, me, next, r]);
  const enter = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    const year = +toEn(f.year), local = readLocal();
    if (!f.code.trim()) return setErr('کد دعوت را بنویسید.');
    if (f.fresh) {
      if (f.name.trim().length < 2) return setErr('اسم کوچکتان را بنویسید، دست‌کم دو حرف.');
      if (year > 1900) return setErr('سال تولد را شمسی بنویسید، مثل ۱۳۷۲.');
      if (!(year >= 1290 && year < 1500)) return setErr('سال تولد را چهاررقمی بنویسید، مثل ۱۳۷۲.');
      if (!f.gender) return setErr('خانم یا آقا را انتخاب کنید.');
      if (!f.ok) return setErr('برای ساختن حساب، شرایط استفاده را بپذیرید.');
    }
    setBusy(true); setErr('');
    try {
      const x = f.fresh ? await api<EnterResult>('POST', '/auth/signup', { code: f.code, first_name: f.name.trim(), birth_year: year, gender: f.gender, accept_terms: true, profile: local ?? {} }) : await api<EnterResult>('POST', '/auth/enter', { code: f.code });
      if (x.needs_signup) { set({ fresh: true }); return setBusy(false); }
      mine.current = true; let m = x.me!; signIn(x.token!, m);
      if (!f.fresh && local && !isEmpty(local)) { const add = missingFrom(m, local); if (!isEmpty(add)) try { m = await api<Me>('PATCH', '/me', add); signIn(x.token!, m); } catch {} }
      dropLocal(); markSeen(); draft = BLANK;
      r.replace(f.fresh && !isReady(m) ? '/setup/' + (next ? '?next=' + encodeURIComponent(next) : '') : next ?? '/');
    } catch (e) {
      const k = (e as ApiFail).code; setBusy(false);
      if (k === 'bad_code' && f.fresh) set({ fresh: false });
      setErr(errorText(e));
    }
  };
  return <Screen cta={<><Btn type="submit" form="login" busy={busy}>{f.fresh ? 'ساختن حساب' : 'ورود'}</Btn></>}>
    <Top /><h1>{f.fresh ? 'ساختن حساب' : 'ورود با کد دعوت'}</h1>
    <p className="sub">{f.fresh ? 'کد درست است. چند مورد دیگر مانده تا حسابتان ساخته شود.' : 'تیم «بیا» به هر نفر یک کد جدا می‌دهد. با همان کد روی گوشی دیگر هم وارد حساب خودتان می‌شوید.'}</p>
    <form id="login" onSubmit={enter} noValidate>
      {!f.fresh && <><label className="q" htmlFor="code" style={{ display: 'block' }}>کد دعوت</label>
        <input id="code" className="fd" dir="ltr" value={f.code} onChange={(e) => set({ code: e.target.value })} autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go" maxLength={24} style={{ textAlign: 'center', fontSize: 20, fontWeight: 600 }} /></>}
      {f.fresh && <>
        <label className="q" htmlFor="name" style={{ display: 'block' }}>اسم کوچک</label><input id="name" className="fd" value={f.name} onChange={(e) => set({ name: e.target.value })} autoFocus autoComplete="given-name" maxLength={24} />
        <label className="q" htmlFor="year" style={{ display: 'block' }}>سال تولد، شمسی</label><input id="year" className="fd" value={f.year} onChange={(e) => set({ year: e.target.value })} inputMode="numeric" autoComplete="off" placeholder="مثل ۱۳۷۲" maxLength={4} />
        <p className="fn" style={{ margin: '8px 4px 0' }}>«بیا» برای ۱۸ سال به بالاست. دیگران پیش از همراه شدن فقط بازهٔ سنی شما را می‌بینند.</p>
        <p className="q">خانم یا آقا</p><Seg<Gender> items={[['f', 'خانم'], ['m', 'آقا']]} value={f.gender} onChange={(gender) => set({ gender })} />
        <p className="fn" style={{ margin: '8px 4px 0' }}>برای برنامه‌های ویژهٔ خانم‌ها لازم است. بعد از ساختن حساب، فقط تیم می‌تواند عوضش کند.</p>
        <div className="list" style={{ marginTop: 22 }}>
          <button type="button" role="checkbox" aria-checked={f.ok} className={'row' + (f.ok ? ' on' : '')} onClick={() => set({ ok: !f.ok })}><span className="ck"><Icon n="ok" /></span><span className="g">شرایط استفاده را می‌پذیرم</span></button>
          <Link className="row" href="/terms/"><span className="g lk" style={{ minHeight: 0 }}>خواندن شرایط استفاده</span><Icon n="chev" c="chv" /></Link></div>
      </>}
      {err && <p className="err" role="alert">{err}</p>}
      {f.fresh && <button type="button" className="lk" style={{ marginTop: 8 }} onClick={() => set({ fresh: false })}>کد دیگری دارم</button>}
    </form>
  </Screen>;
}
