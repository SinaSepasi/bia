'use client';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PlanCard } from '@shared/contract.ts';
import { LEVEL, PART } from '@shared/rules.ts';
import { dayText, fa } from '@shared/format.ts';
import { fileSrc, token, useGet, useMe } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Chip, Icon, Tabs, ratingText, tone } from '@/ui/index.tsx';
import { map } from './engine.ts';
import { spotOf } from './data.ts';
import { useMouseScroll } from './hs.ts';
import st from './map.module.css';

/** صافی و کارت انتخاب‌شده با رفتن به صفحهٔ دیگر و برگشتن می‌ماند */
const keep: { cat: 'n' | 'c' | null; women: boolean; day: string | null; sel: string | null; view: string } = { cat: null, women: false, day: null, sel: null, view: '' };
const PAD: [number, number, number, number] = [200, 76, 370, 76];
/** بیشتر از این تعداد، برنامه‌های یک مقصد یک سنجاق می‌شوند */
const CROWD = 8;
const seats = (p: PlanCard) => (p.left > 0 ? `${fa(p.left)} جای خالی` : 'پر شده');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function Card({ p, mine }: { p: PlanCard; mine: boolean }) {
  return <Link href={`/plan/?id=${p.id}`} className="cd" data-id={p.id} prefetch={false} draggable={false}>
    <span className={'tag t' + tone(p.activity)}><Icon n={p.activity} c="s" />{p.activity === 'hike' ? 'طبیعت' : 'شهر'}{p.women_only && '، ویژهٔ خانم‌ها'}{p.is_event && '، رویداد'}</span>
    <h2>{p.title}</h2>
    <p className="sub">{dayText(p.day)}، {PART[p.part]}، سطح {LEVEL[p.level]}</p>
    {p.common.length > 0 && <ul className={st.common}>{p.common.slice(0, 2).map((t) => <li key={t}><Icon n="ok" c="s" />{t}</li>)}</ul>}
    <div className="ft"><Avatar p={p.host} /><span className="g"><h3 className="el">{mine ? 'برنامهٔ شما' : p.host.name}</h3><span className="fn">{ratingText(p.host.rating)}</span></span>
      <span style={{ textAlign: 'left' }}><b style={{ display: 'block', fontSize: 14, color: p.left > 0 ? undefined : 'var(--l2)' }}>{seats(p)}</b><span className="fn">{p.companions_count ? `${fa(p.companions_count)} نفر همراه` : 'هنوز بدون همراه'}</span></span></div>
  </Link>;
}

export function MapScreen() {
  const r = useRouter(), { me, ready } = useMe(), [go, setGo] = useState(false);
  useEffect(() => { if (!token() && !localStorage.getItem('bia.seen')) r.replace('/welcome/'); else setGo(true); }, [r]);
  const { data, error, loading, savedAt, reload } = useGet<{ items: PlanCard[] }>(go ? '/plans' : null);
  const engine = useSyncExternalStore(map.subscribe, () => map.state, () => 'idle' as const);
  const [f, setF] = useState(() => ({ cat: keep.cat, women: keep.women, day: keep.day })), [picked, setPicked] = useState(keep.sel);
  const car = useRef<HTMLDivElement>(null), chips = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null), osm = useRef<HTMLSpanElement>(null);
  const change = (x: Partial<typeof f>) => setF((o) => { const n = { ...o, ...x }; Object.assign(keep, n); return n; });

  /* هر ۳۰ ثانیه، فقط وقتی صفحه جلوی چشم است */
  useEffect(() => {
    if (!go) return; let last = Date.now(); const tick = () => { if (document.visibilityState === 'visible' && Date.now() - last > 29_000) { last = Date.now(); void reload(); } };
    const t = setInterval(tick, 30_000); document.addEventListener('visibilitychange', tick); return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [go, reload]);
  /* ورود یا خروج، برنامه‌های قابل دیدن را عوض می‌کند */
  const id = me?.id ?? null, was = useRef<string | null | undefined>(undefined);
  useEffect(() => { if (!ready) return; if (was.current !== undefined && was.current !== id) void reload(); was.current = id; }, [ready, id, reload]);

  const open = useMemo(() => (data?.items ?? []).filter((p) => p.state === 'open' || p.state === 'full'), [data]);
  const days = useMemo(() => [...new Set(open.map((p) => p.day))].sort(), [open]);
  const women = f.women && me?.gender === 'f', day = f.day && days.includes(f.day) ? f.day : null, filtered = !!(f.cat || women || day);
  const list = useMemo(() => open.filter((p) => (!f.cat || tone(p.activity) === f.cat) && (!women || p.women_only) && (!day || p.day === day)), [open, f.cat, women, day]);
  const sel = list.find((p) => p.id === picked) ?? list[0] ?? null;

  const slideTo = (pid: string) => { const c = car.current, e = c?.querySelector<HTMLElement>(`[data-id="${pid}"]`); if (c && e) c.scrollBy({ left: e.getBoundingClientRect().right - c.getBoundingClientRect().right + 16, behavior: calm() ? 'auto' : 'smooth' }); };
  const pick = (pid: string) => { keep.sel = pid; setPicked(pid); };
  const step = (d: 1 | -1) => { const i = list.findIndex((p) => p.id === keepSel.current), n = list[Math.min(list.length - 1, Math.max(0, i + d))]; if (n) { pick(n.id); slideTo(n.id); } };
  const keepSel = useRef<string | null>(null); keepSel.current = sel?.id ?? null;
  const stepRef = useRef(step); stepRef.current = step;
  useMouseScroll(car, (d) => stepRef.current(d), list.length > 0); useMouseScroll(chips, undefined, go);

  /* سنجاق‌ها */
  useEffect(() => {
    const d = map.data; if (engine !== 'ready' || !d || !data) return;
    const groups = new Map<string, PlanCard[]>(); for (const p of list) { const k = list.length > CROWD ? p.place_id : p.id; groups.set(k, [...(groups.get(k) ?? []), p]); }
    const at = (p: PlanCard) => spotOf(p.place_id, d);
    map.onPick = (k) => { const g = groups.get(k); if (!g) return; const i = g.findIndex((p) => p.id === keepSel.current), n = g[(i + 1) % g.length]; pick(n.id); slideTo(n.id); };
    map.setPins([...groups].map(([k, g]) => {
      const p = g.find((x) => x.id === sel?.id) ?? g[0], [x, y] = at(p), more = g.length - 1;
      return { id: k, x, y, on: p.id === sel?.id, dim: g.every((q) => q.state === 'full'), text: PART[p.part] + (more ? ` \u2066+${fa(more)}\u2069` : ''), label: `${p.title}، ${dayText(p.day)}، ${PART[p.part]}${p.state === 'full' ? '، پر شده' : ''}${p.host.id === id ? '، برنامهٔ شما' : ''}${more ? ` و ${fa(more)} برنامهٔ دیگر همین‌جا` : ''}`, color: `var(--${tone(p.activity)})`, name: p.host.id === id ? 'شما' : p.host.name, photo: p.host.photo && fileSrc(p.host.photo) };
    }), [...new Set(list.map((p) => p.place_id))].filter((x) => x !== sel?.place_id).map((place) => ({ place, on: false })).concat(sel ? [{ place: sel.place_id, on: true }] : []));
    if (!sel) return;
    const view = list.map((p) => p.id).sort().join(), [x, y] = at(sel);
    if (view !== keep.view) { keep.view = view; map.focus([at(sel), ...list.map(at)], { pad: PAD, max: 1, lead: true }, true); return; }
    const X = x * map.k + map.x, Y = y * map.k + map.y; if (X < 70 || X > map.w - 70 || Y < 180 || Y > map.h - 350) map.focus([[x, y]], { pad: PAD, max: Math.max(map.k, map.min() * 1.35) });
  }, [engine, data, list, sel, id]);

  /* کارت‌ها: با هر فهرست تازه روی کارت انتخاب‌شده می‌ایستد؛ با ورق زدن، سنجاق عوض می‌شود */
  const ids = list.map((p) => p.id).join();
  useEffect(() => {
    const c = car.current; if (!c) return; const e = keepSel.current && c.querySelector(`[data-id="${keepSel.current}"]`); if (e) c.scrollLeft += e.getBoundingClientRect().right - c.getBoundingClientRect().right + 16;
    let t = 0; const on = () => { clearTimeout(t); t = window.setTimeout(() => { const x = c.getBoundingClientRect().right - 16, gap = (n: Element) => Math.abs(n.getBoundingClientRect().right - x), b = [...c.children].sort((a, z) => gap(a) - gap(z))[0] as HTMLElement | undefined; if (b?.dataset.id && b.dataset.id !== keepSel.current) pick(b.dataset.id); }, 90); };
    c.addEventListener('scroll', on, { passive: true }); return () => { clearTimeout(t); c.removeEventListener('scroll', on); };
  }, [ids]);
  /* خط © همیشه درست بالای کارت‌هاست */
  useEffect(() => { const e = foot.current?.firstElementChild as HTMLElement | null, o = osm.current; if (!e || !o) return; const put = () => { const p = o.offsetParent as HTMLElement | null; if (p) o.style.bottom = p.clientHeight - e.offsetTop + (e.classList.contains('car') ? -6 : 6) + 'px'; }; const ro = new ResizeObserver(put); ro.observe(e); put(); return () => ro.disconnect(); });

  if (!go) return null;
  const toNew = me || !ready ? '/new/' : `/login/?next=${encodeURIComponent('/new/')}`;
  return <>
    <div className="scr m">
      <div className="mt">
        <Link href="/search/" className="sb gl"><Icon n="find" /><span className="el">کجا، چه روزی، با چه کسی؟</span></Link>
        {!!me?.unseen_news && <Link href="/news/" className={'rd gl ' + st.bell} aria-label={`${fa(me.unseen_news)} خبر تازه`}><svg className="ic" viewBox="0 0 24 24" aria-hidden><path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4" /></svg><span className="bdg">{fa(Math.min(99, me.unseen_news))}</span></Link>}
        <Link href={toNew} className="rd o" aria-label="ثبت برنامهٔ تازه"><Icon n="plus" /></Link>
      </div>
      <div className={'fl hs ' + st.chips} ref={chips}>
        {(['n', 'c'] as const).map((c) => <Chip key={c} tone={c} on={f.cat === c} onClick={() => change({ cat: f.cat === c ? null : c })}><Icon n={c === 'n' ? 'hike' : 'run'} />{c === 'n' ? 'طبیعت' : 'شهر'}</Chip>)}
        {me?.gender === 'f' && <Chip on={women} onClick={() => change({ women: !women })}>ویژهٔ خانم‌ها</Chip>}
        {days.length > 1 && <Chip on={!day} onClick={() => change({ day: null })}>همهٔ روزها</Chip>}
        {days.map((d) => <Chip key={d} on={day === d} onClick={() => change({ day: day === d ? null : d })}>{dayText(d)}</Chip>)}
      </div>
      {engine === 'failed' && <div className={st.lost}><span className="sub">نقشه گرفته نشد.</span><button type="button" className="lk" onClick={() => void map.show(true)}>دوباره</button></div>}
      <div ref={foot} style={{ pointerEvents: 'none' }}>
        {list.length > 0 ? <div className={'car hs ' + st.on} ref={car} role="region" aria-label="برنامه‌ها">{list.map((p) => <Card key={p.id} p={p} mine={p.host.id === id} />)}</div>
          : loading || (!data && !error) ? <div className={'emp ' + st.on} aria-busy="true" aria-label="در حال گرفتن برنامه‌ها"><div className="sk" style={{ height: 20, width: '40%', margin: 0 }} /><div className="sk" style={{ height: 28, width: '75%' }} /><div className="sk" style={{ height: 48 }} /></div>
          : error ? <div className={'emp ' + st.on}><h2>برنامه‌ها گرفته نشد</h2><p className="sub">{errorText(error)}</p><Btn onClick={() => void reload()}>دوباره امتحان کنید</Btn></div>
          : <div className={'emp ' + st.on}><h2>{filtered ? 'با این انتخاب برنامه‌ای نیست' : 'هنوز برنامه‌ای روی نقشه نیست'}</h2><p className="sub">{filtered ? 'انتخاب‌ها را بردارید یا خودتان یک برنامه بگذارید.' : 'روز و مسیرتان را بگذارید تا همراه پیدا شود.'}</p>
            {filtered && <Btn k="sec" onClick={() => change({ cat: null, women: false, day: null })}>دیدن همهٔ برنامه‌ها</Btn>}<Link href={toNew} className="btn pro">گذاشتن برنامه</Link></div>}
      </div>
      <span className={'osm ' + st.osm} dir="ltr" ref={osm}>© OpenStreetMap</span>
      {savedAt && <span className={st.old}>بدون اینترنت؛ فهرست ذخیره‌شده</span>}
    </div>
    <Tabs />
  </>;
}
