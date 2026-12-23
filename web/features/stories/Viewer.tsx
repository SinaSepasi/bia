'use client';
import { useEffect, useRef, useState } from 'react';
import { api, changed, fileSrc } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Icon, closeSheet, toast } from '@/ui/index.tsx';
import { fa } from '@shared/format.ts';
import type { MediaView } from '@shared/contract.ts';
import { Portal } from '@/features/safety/overlay.tsx';
import c from './stories.module.css';

/** نمایش تمام‌صفحه. استوری‌ها با نوار زمان خودشان جلو می‌روند؛ عکس‌ها با لمس دو طرف صفحه. */
export function Viewer({ items, start = 0, onClose }: { items: MediaView[]; start?: number; onClose: () => void }) {
  const [list, setList] = useState(items), [i, setI] = useState(start), [ready, setReady] = useState(false), [hold, setHold] = useState(false), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null), down = useRef(0), asking = useRef(false), close = useRef(onClose); close.current = onClose;
  const m = list[i], story = m?.kind === 'story';
  const next = () => (i + 1 < list.length ? (setReady(false), setI(i + 1)) : story ? closeSheet() : undefined);
  const prev = () => { if (i > 0) { setReady(false); setI(i - 1); } };
  const keys = useRef({ next, prev }); keys.current = { next, prev };
  useEffect(() => {
    window.history.pushState({ ...window.history.state, sheet: 1 }, '');
    const pop = () => { if (asking.current) { asking.current = false; setAsk(false); setErr(''); } else close.current(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeSheet(); else if (asking.current) return; else if (e.key === 'ArrowLeft') keys.current.next(); else if (e.key === 'ArrowRight') keys.current.prev(); };
    window.addEventListener('popstate', pop); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('popstate', pop); window.removeEventListener('keydown', key); };
  }, []);
  useEffect(() => { box.current?.focus(); });
  const askRemove = () => { window.history.pushState({ ...window.history.state, sheet: 1 }, ''); asking.current = true; setAsk(true); };
  async function remove() {
    setBusy(true); setErr('');
    try {
      await api('DELETE', `/media/${m.id}`); const rest = list.filter((x) => x.id !== m.id); toast(story ? 'استوری برداشته شد' : 'عکس برداشته شد');
      if (rest.length) { closeSheet(); setReady(false); setList(rest); setI(Math.min(i, rest.length - 1)); } else { asking.current = false; window.history.go(-2); }
      changed();
    } catch (e) { setErr(errorText(e)); }
    setBusy(false);
  }
  if (!m) return null;
  const press = { onPointerDown: () => { down.current = Date.now(); setHold(true); }, onPointerUp: () => setHold(false), onPointerLeave: () => setHold(false), onPointerCancel: () => setHold(false) };
  const tap = (f: () => void) => () => { if (down.current && Date.now() - down.current > 350) return; f(); };
  return <Portal><div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${story ? 'استوری' : 'عکس'} ${m.owner.name}`} className={`${c.view} ${hold || ask || !ready ? c.stop : ''}`}>
    <img className={c.back} src={fileSrc(m.url)} alt="" aria-hidden /><img key={m.id} src={fileSrc(m.url)} alt={`${story ? 'استوری' : 'عکس'} ${m.owner.name} از ${m.plan_title}`} draggable={false} onLoad={() => setReady(true)} onError={() => { setReady(true); setErr('این عکس باز نشد.'); }} />
    <div className={c.shade} />
    {story && <div className={c.bars}>{list.map((x, k) => <i key={x.id}><b className={k < i ? c.full : k === i ? c.run : ''} onAnimationEnd={k === i ? next : undefined} /></i>)}</div>}
    <div className={c.head}><Avatar p={m.owner} /><span className="g"><h3>{m.owner.name}</h3><span style={{ fontSize: 13, lineHeight: '20px', display: 'block' }}>{m.plan_title}</span></span>
      {m.can_remove && <button type="button" onClick={askRemove} aria-label={story ? 'برداشتن این استوری' : 'برداشتن این عکس'}><svg className="ic" viewBox="0 0 24 24" aria-hidden><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg></button>}
      <button type="button" onClick={closeSheet} aria-label="بستن"><Icon n="x" /></button></div>
    {(story || i > 0) && <button type="button" className={c.nav} style={{ right: 0 }} {...press} onClick={tap(prev)} aria-label="قبلی" />}
    {(story || i + 1 < list.length) && <button type="button" className={c.nav} style={{ left: 0 }} {...press} onClick={tap(next)} aria-label="بعدی" />}
    <div className={c.foot}><span>{!story && list.length > 1 ? `${fa(i + 1)} از ${fa(list.length)}، ` : ''}{m.audience === 'all' ? 'برای همه' : 'فقط همراه‌های این برنامه'}</span></div>
    {ask && <><div className={c.veil} onClick={closeSheet} /><div className={c.ask} role="alertdialog" aria-label="تأیید برداشتن"><h2>{story ? 'این استوری برداشته شود؟' : 'این عکس برداشته شود؟'}</h2><p className="sub">برای همه پاک می‌شود و برنمی‌گردد.</p>{err && <p className="err" role="alert">{err}</p>}<Btn k="dg" busy={busy} onClick={() => void remove()}>برداشتن</Btn><Btn k="wh" onClick={closeSheet}>انصراف</Btn></div></>}
  </div></Portal>;
}
