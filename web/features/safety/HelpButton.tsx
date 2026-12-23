'use client';
import { useState } from 'react';
import { Btn, Icon, Sheet, closeSheet } from '@/ui/index.tsx';
import { Portal } from './overlay.tsx';
const NUMBERS = [['112', '۱۱۲', 'حادثه در کوه', 'هلال‌احمر'], ['115', '۱۱۵', 'آسیب یا حال بد', 'اورژانس'], ['110', '۱۱۰', 'مزاحمت یا خطر', 'پلیس']] as const;
/** دکمهٔ کمک فوری با سه شماره؛ بدون اینترنت و بدون ورود کار می‌کند. row یعنی ردیف داخل list */
export function HelpButton({ row }: { row?: boolean }) {
  const [open, set] = useState(false);
  return <>
    {row
      ? <button type="button" className="row" onClick={() => set(true)}><Icon n="sos" /><span className="g"><h3>کمک فوری</h3><span className="fn">تماس با ۱۱۲، ۱۱۵ یا ۱۱۰</span></span><Icon n="chev" c="chv" /></button>
      : <button type="button" onClick={() => set(true)} style={{ height: 44, borderRadius: 22, padding: '0 14px', background: '#fff', color: '#C8102E', display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 15 }}><Icon n="sos" />کمک فوری</button>}
    {open && <Portal><Sheet title="کمک فوری" onClose={() => set(false)}>
      <p className="sub">با یک لمس تماس گرفته می‌شود. بدون اینترنت هم کار می‌کند.</p>
      <div className="list">{NUMBERS.map(([n, f, t, who]) => <a key={n} className="row" href={`tel:${n}`} style={{ minHeight: 68 }} aria-label={`تماس با ${f}، ${t}`}>
        <span className="nob" style={{ background: '#FDECEE', color: '#C8102E' }}><Icon n="sos" /></span><span className="g"><h3>{t}</h3><span className="fn">{who}</span></span><span className="v" style={{ fontSize: 22 }}>{f}</span></a>)}</div>
      <Btn k="wh" onClick={closeSheet}>بستن</Btn>
    </Sheet></Portal>}
  </>;
}
