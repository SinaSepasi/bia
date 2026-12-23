'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { Activity, PlanCard, SearchCriteria, SearchResult } from '@shared/contract.ts';
import { ACTIVITY, DAY, LEVEL, PART, WEEKDAY, dayOf, weekdayOf } from '@shared/rules.ts';
import { dayText, dec, fa, joint, num } from '@shared/format.ts';
import { PLACES, placeOf } from '@shared/places.ts';
import { api, useGet, useMe, type ApiFail } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Chip, Empty, Head, Icon, LinkBtn, Loading, Msg, Screen, Top, ratingText, tone } from '@/ui/index.tsx';
import { RouteThumb } from '@/features/map/RouteThumb.tsx';
import { loadRoutes, type Route } from '@/features/map/data.ts';
import { ACTS, chipsOf, dayWords, newHref, none, partWords, placeWords, speak, without } from './speak.ts';
import st from './search.module.css';

const EXAMPLES = ['یه صبح آروم تو کوه، با یکی کم‌حرف، جمعه نه', 'دنبال یک نفر برای دویدن در پارک لاله', 'آخر هفته، یک مسیر سبک در درکه یا دربند'];
type Hit = PlanCard & { why?: string[] };
/** آخرین جواب؛ برگشتن از صفحهٔ برنامه نباید دوباره منتظر بماند */
let last: { q: string; me: string | null; data: SearchResult } | null = null;
const seats = (p: PlanCard) => (p.left > 0 ? `${fa(p.left)} جای خالی` : 'پر شده');
const when = (p: PlanCard) => `${dayText(p.day)}، ${PART[p.part]}`;
const VOICE = ['سکوت را دوست دارد', 'در راه گفت‌وگو می‌کند'];
const planHref = (p: PlanCard) => `/plan/?id=${p.id}`;
const login = (next: string) => `/login/?next=${encodeURIComponent(next)}`;

const Why = ({ items }: { items: string[] }) => (items.length ? <ul className={st.why}>{items.map((t) => <li key={t}><Icon n="ok" c="s" />{t}</li>)}</ul> : null);
const Row = ({ p, mine }: { p: Hit; mine?: boolean }) => <Link href={planHref(p)} className="row" style={{ alignItems: 'flex-start' }} prefetch={false}>
  <span className="th"><RouteThumb placeId={p.place_id} /></span>
  <span className="g"><h3>{p.title}</h3><span className="sub" style={{ display: 'block' }}>{when(p)}، سطح {LEVEL[p.level]}</span><span className="fn">{mine ? 'برنامهٔ شما' : p.host.name}، {seats(p)}{p.women_only && '، ویژهٔ خانم‌ها'}</span><Why items={(p.why ?? p.common).slice(0, 2)} /></span>
  <span style={{ alignSelf: 'center' }}><Icon n="chev" c="chv" /></span>
</Link>;
/** نزدیک‌ترین برنامه به جمله، بزرگ و با دلیل‌هایش */
const Best = ({ p, route }: { p: Hit; route?: Route }) => <Link href={planHref(p)} className={st.best} prefetch={false}>
  <RouteThumb placeId={p.place_id} pad={26} style={{ width: '100%', height: 176, display: 'block' }} />
  <div className={st.body}>
    <span className={'tag t' + tone(p.activity)}><Icon n={p.activity} c="s" />{p.activity === 'hike' ? 'طبیعت' : 'شهر'}{p.women_only && '، ویژهٔ خانم‌ها'}</span>
    <h2>{p.title}</h2><p className="sub">{[when(p), `سطح ${LEVEL[p.level]}`, p.ascent_m ? `${num(p.ascent_m)} متر صعود` : p.distance_km ? `${dec(p.distance_km)} کیلومتر` : route?.loop ? `مسیر ${dec(route.loop)} کیلومتری` : ''].filter(Boolean).join('، ')}</p>
    <div className={st.host}><Avatar p={p.host} /><span className="g"><h3>{p.host.name}</h3><span className="fn">{ratingText(p.host.rating)}، {seats(p)}</span></span><Icon n="chev" c="chv" /></div>
    <Why items={p.why ?? p.common} />
  </div>
</Link>;
/** چند مقصد در جمله: کنار هم، با عدد مسیر */
function Places({ ids, plans, routes, onPick }: { ids: string[]; plans: Hit[]; routes: Record<string, Route>; onPick: (id: string) => void }) {
  return <div className={'cmp ' + st.cmp}>{ids.map((id) => {
    const p = placeOf(id)!, r = p.route ? routes[p.route] : undefined, n = plans.filter((x) => x.place_id === id).length;
    return <button type="button" key={id} onClick={() => onPick(id)} aria-label={`فقط ${p.name}`}><RouteThumb placeId={id} pad={16} style={{ width: '100%', height: 120, display: 'block' }} /><span className="p" style={{ display: 'block' }}><h3>{p.name}</h3>
      <span className="fn">{r ? (r.loop ? `مسیر ${dec(r.loop)} کیلومتری` : `${dec(r.km!)} کیلومتر، ${num(Math.round((r.max! - r.e0!) / 10) * 10)} متر صعود`) : p.about}<br />{n ? `${fa(n)} برنامه` : 'بدون برنامه'}</span></span></button>;
  })}</div>;
}
const NoPlan = ({ c, href }: { c: SearchCriteria; href: string }) => {
  const t = [c.activity && ACTIVITY[c.activity], placeWords(c.place_ids), dayWords(c), partWords(c.parts)].filter(Boolean).join('، ');
  return <Empty title="هنوز برنامه‌ای با این مشخصات نیست" text={t ? `خودتان یک برنامه بگذارید: ${t}.` : 'خودتان یک برنامه بگذارید تا دیگران پیدایش کنند.'}><LinkBtn href={href}>گذاشتن همین برنامه</LinkBtn></Empty>;
};
/** وقتی جمله فهمیده نشد یا جواب نرسید: انتخاب با دکمه، روی همان فهرست برنامه‌های نقشه */
function Picker({ title, text }: { title: string; text: string }) {
  const { data, error, loading, savedAt, reload } = useGet<{ items: PlanCard[] }>('/plans'), [c, setC] = useState(none), { me } = useMe(), today = Date.now() / 1000;
  const set = (x: Partial<SearchCriteria>) => setC((o) => ({ ...o, ...x })), any = !!(c.activity || c.day || c.place_ids.length), make = newHref(c, me?.gender === 'f');
  const hit = (data?.items ?? []).filter((p) => p.left > 0 && (!c.activity || p.activity === c.activity) && (!c.day || p.day === c.day) && (!c.place_ids.length || c.place_ids.includes(p.place_id)));
  const pick = (on: boolean, t = '') => `chip f${t}${on ? ' on' : ''} ${st.tap}`;
  return <>
    <div className="bl"><h2>{title}</h2><p className="sub">{text}</p>
      <p className={st.q}>چه برنامه‌ای؟</p><div className="wr">{ACTS.map((a) => <Chip key={a} className={pick(c.activity === a, ' c' + tone(a))} on={c.activity === a} onClick={() => set({ activity: c.activity === a ? null : a })}><Icon n={a} />{ACTIVITY[a]}</Chip>)}</div>
      <p className={st.q}>چه روزی؟</p><div className="wr">{Array.from({ length: 7 }, (_, i) => dayOf(today + i * DAY)).map((d) => <Chip key={d} className={pick(c.day === d)} on={c.day === d} onClick={() => set({ day: c.day === d ? null : d })}>{dayText(d)}</Chip>)}</div>
      <p className={st.q}>کجا؟</p><div className="wr">{PLACES.map((p) => { const on = c.place_ids[0] === p.id; return <Chip key={p.id} className={pick(on)} on={on} onClick={() => set({ place_ids: on ? [] : [p.id] })}>{p.name}</Chip>; })}</div></div>
    {savedAt && <Msg icon="clock">اینترنت وصل نیست. این فهرست از آخرین باری است که وصل بودید.</Msg>}
    {loading && !data ? <Loading /> : error && !data ? <Empty title="برنامه‌ها گرفته نشد" text={errorText(error)}><Btn onClick={() => void reload()}>دوباره امتحان کنید</Btn></Empty>
      : hit.length ? <><Head t={any ? `${fa(hit.length)} برنامه` : 'همهٔ برنامه‌ها'} /><div className="list">{hit.map((p) => <Row key={p.id} p={p} mine={!!me && p.host.id === me.id} />)}</div></>
      : <NoPlan c={c} href={me ? make : login(make)} />}
  </>;
}

const RELAX = { part: 'وقت روز', place: 'مکان', day: 'روز' };
/** صفحه‌ای که از روی جملهٔ کاربر چیده می‌شود */
function Composed({ r, ask, signed, woman }: { r: SearchResult; ask: (c: SearchCriteria) => void; signed: boolean; woman: boolean }) {
  const c = r.criteria, plans = r.plans, [routes, setRoutes] = useState<Record<string, Route>>({}), [more, setMore] = useState(false);
  useEffect(() => { let on = true; loadRoutes().then((x) => on && setRoutes(x), () => {}); return () => { on = false; }; }, []);
  const make = newHref(c, woman), href = signed ? make : login(make);
  const named = c.place_ids.length > 1 && c.place_ids.length <= 4, one = c.place_ids.length === 1 ? placeOf(c.place_ids[0]) : null, best = plans[0], rest = plans.slice(1);

  /* عنوان با کلمه‌های خود جمله */
  const place = c.place_ids.length > 0 && !r.relaxed.includes('place') ? ` در ${placeWords(c.place_ids)}` : '';
  const title = r.exact ? `${fa(plans.length)} ${c.activity ? `برنامهٔ ${ACTIVITY[c.activity]}` : 'برنامه'}${place}` : 'دقیقاً همین نبود؛ این‌ها نزدیک‌ترند.';
  const note = r.exact ? [dayWords(c), partWords(c.parts), c.not_weekdays.length > 0 && `به‌جز ${joint(c.not_weekdays.map((d) => WEEKDAY[d]))}`, c.quiet ? 'اول آن‌ها که سکوت را دوست دارند' : c.talkative && 'اول آن‌ها که گفت‌وگو می‌کنند'].filter(Boolean).join('، ') : r.relaxed.length ? `${joint(r.relaxed.map((x) => RELAX[x]))} با چیزی که گفتید فرق دارد.` : '';

  /* پرسش بعدی، فقط وقتی هنوز انتخاب زیاد است */
  const acts = ACTS.filter((a) => plans.some((p) => p.activity === a)), days = [...new Set(plans.map((p) => p.day))].sort().slice(0, 5);
  const next: [string, [string, SearchCriteria][]] | null = plans.length < 4 ? null
    : !c.activity && acts.length > 1 ? ['کدام را می‌خواهید؟', acts.map((a: Activity): [string, SearchCriteria] => [ACTIVITY[a], { ...c, activity: a }])]
    : !c.day && days.length > 1 ? ['چه روزی برایتان بهتر است؟', days.map((d): [string, SearchCriteria] => [dayText(d), { ...c, day: d, day_to: null, not_weekdays: c.not_weekdays.filter((w) => w !== weekdayOf(d)) }])] : null;

  /* بقیهٔ برنامه‌ها، دسته‌بندی‌شده با همان چیزی که کاربر گفته است */
  let groups: [string, Hit[]][];
  if (c.quiet || c.talkative) { const v = (p: Hit) => !!p.why?.some((w) => VOICE.includes(w)); groups = [[c.quiet ? 'این‌ها هم سکوت را دوست دارند' : 'این‌ها هم اهل گفت‌وگو هستند', rest.filter(v)], ['برنامه‌های دیگر', rest.filter((p) => !v(p))]]; }
  else if (c.day_to && !r.relaxed.includes('day')) groups = [...new Set(rest.map((p) => p.day))].sort().map((d): [string, Hit[]] => [dayText(d), rest.filter((p) => p.day === d)]);
  else groups = [['برنامه‌های دیگر', rest]];
  let room = more ? Infinity : 5; const shown = groups.map(([t, l]): [string, Hit[]] => { const x = l.slice(0, room); room -= x.length; return [t, x]; }).filter(([, l]) => l.length);
  const hidden = rest.length - shown.reduce((a, [, l]) => a + l.length, 0);

  if (c.women_only && !woman) return <Empty title="برنامه‌های ویژهٔ خانم‌ها" text={signed ? 'این برنامه‌ها فقط برای خانم‌ها دیده می‌شود.' : 'این برنامه‌ها بعد از ورود، برای خانم‌ها دیده می‌شود.'}>{signed ? <Btn onClick={() => ask(without(c, 'women'))}>جست‌وجو بین همهٔ برنامه‌ها</Btn> : <LinkBtn href={login('/search/?q=' + encodeURIComponent(speak(c)))}>ورود</LinkBtn>}</Empty>;
  const known = !!c.companion && plans.some((p) => p.host.id === c.companion!.id);
  return <>
    {c.companion && <div className="list" style={{ marginTop: 14 }}><Link href={`/user/?id=${c.companion.id}`} className="row"><Avatar p={c.companion} /><span className="g"><h3>{c.companion.name}</h3><span className="fn">{known ? 'با هم رفته‌اید و الان برنامهٔ باز دارد' : 'با هم رفته‌اید؛ الان برنامهٔ بازی ندارد'}</span></span><Icon n="chev" c="chv" /></Link></div>}
    {c.companion && !known && <div style={{ marginTop: 12 }}><LinkBtn href={href}>گذاشتن برنامهٔ تازه با {c.companion.name}</LinkBtn></div>}
    {!best ? <>{one && <div className={st.band}><RouteThumb placeId={one.id} pad={26} style={{ width: '100%', height: 168, display: 'block' }} /><p><b>{one.name}</b>، {one.about}</p></div>}<NoPlan c={c} href={href} /></> : <>
      <div className={st.head}><h2>{title}</h2>{note && <p className="sub">{note}</p>}{one && place && <p className="sub">{one.about}</p>}</div>
      {named && <Places ids={c.place_ids} plans={place ? plans : []} routes={routes} onPick={(id) => ask({ ...c, place_ids: [id] })} />}
      <Best p={best} route={routes[placeOf(best.place_id)?.route ?? '']} />
      {next && <div className="bl"><h3>{next[0]}</h3><div className="wr">{next[1].map(([t, n]) => <button type="button" key={t} className={'chip f ' + st.tap} onClick={() => ask(n)}>{t}</button>)}</div></div>}
      {shown.map(([t, l]) => <div key={t}><Head t={t} /><div className="list">{l.map((p) => <Row key={p.id} p={p} />)}</div></div>)}
      {hidden > 0 && <Btn k="wh" style={{ marginTop: 12 }} onClick={() => setMore(true)}>دیدن {fa(hidden)} برنامهٔ دیگر</Btn>}
      <div style={{ marginTop: 20 }}><LinkBtn href={href} k={r.exact ? 'sec' : 'pro'}>گذاشتن برنامه با همین مشخصات</LinkBtn></div>
    </>}
  </>;
}

export function SearchScreen() {
  const q = (useSearchParams().get('q') ?? '').trim().slice(0, 400), { me } = useMe(), id = me?.id ?? null, box = useRef<HTMLInputElement>(null), seen = useRef(q);
  const [text, setText] = useState(q), [data, setData] = useState<SearchResult | null>(last?.q === q ? last.data : null), [err, setErr] = useState<ApiFail | null>(null), [busy, setBusy] = useState(!!q), [again, setAgain] = useState(0);
  useEffect(() => { setText(q); }, [q]);
  useEffect(() => {
    setErr(null); const hit = last?.q === q && last.me === id ? last.data : null; setData((d) => (q ? hit ?? d : null)); if (!q) { setBusy(false); return; }
    const a = new AbortController(); setBusy(true);
    api<SearchResult>('POST', '/search', { text: q }, a.signal).then((d) => { last = { q, me: id, data: d }; setData(d); setBusy(false); }, (e) => { if (a.signal.aborted) return; setErr(e); setBusy(false); });
    return () => a.abort();
  }, [q, id, again]);
  useEffect(() => { if (!q) box.current?.focus({ preventScroll: true }); if (seen.current !== q) { seen.current = q; box.current?.closest('.scr')?.scrollTo({ top: 0 }); } }, [q]);
  /* نشانی بدون درخواست به سرور عوض می‌شود تا جمله در گزارش سرور نماند */
  const go = useCallback((t: string) => { const s = t.trim(); setText(s); window.history.replaceState(null, '', s ? '?q=' + encodeURIComponent(s) : window.location.pathname); setAgain((n) => n + 1); }, []);
  const ask = useCallback((c: SearchCriteria) => go(speak(c)), [go]);
  const chips = data?.understood ? chipsOf(data.criteria) : [], woman = me?.gender === 'f';
  let body: ReactNode;
  if (!q) body = <><Head t="مثلاً" /><div className="list">{EXAMPLES.map((t) => <button type="button" key={t} className="row" onClick={() => go(t)}><span className="g">{t}</span><Icon n="chev" c="chv" /></button>)}</div><p className="fn" style={{ margin: '12px 4px 0' }}>روز، محل، سطح یا اینکه همراهتان چطور آدمی باشد؛ هر کدام را خواستید بنویسید.</p></>;
  else if (err) body = <><div className={st.retry}><span className="sub g">{errorText(err)}</span><button type="button" className="lk" onClick={() => setAgain((n) => n + 1)}>دوباره</button></div><Picker title="با دکمه پیدا کنید" text="جملهٔ شما خوانده نشد. تا آن وقت از این‌ها انتخاب کنید." /></>;
  else if (!data) body = <Loading />;
  else if (!data.understood) body = <Picker title="منظورتان را درست متوجه نشدیم" text="نوع برنامه، روز یا محل را انتخاب کنید." />;
  else body = <>
    {chips.length > 0 && <div className="wr" role="group" aria-label="چیزهایی که از جملهٔ شما فهمیدیم">{chips.map(([k, t]) => <button type="button" key={k} className={'chip ' + st.tap} onClick={() => ask(without(data.criteria, k))} aria-label={`برداشتن ${t}`}>{t}<Icon n="x" /></button>)}</div>}
    {data.criteria.date_note && <Msg icon="clock">{data.criteria.date_note}</Msg>}
    <Composed key={q} r={data} ask={ask} signed={!!me} woman={woman} />
  </>;
  return <Screen>
    <Top /><h1>چه می‌خواهید؟</h1>
    <form className="say" role="search" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { box.current?.blur(); go(text); } }}><input ref={box} value={text} onChange={(e) => setText(e.target.value)} maxLength={400} placeholder="با جملهٔ خودتان بنویسید" autoComplete="off" enterKeyHint="search" aria-label="خواستهٔ شما" /><button type="submit" className="rd" aria-label="جست‌وجو"><Icon n="find" /></button></form>
    <div aria-live="polite" aria-busy={busy} style={{ opacity: busy && data ? 0.55 : 1, transition: 'opacity .15s' }}>{body}</div>
  </Screen>;
}
