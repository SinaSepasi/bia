'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api, asset, fileSrc, useGet, useMe } from '@/lib/api.ts';
import type { ApiFail } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, BackBtn, Btn, Empty, Icon, LinkBtn, Loading, Msg, Screen, Stars, Top, toast } from '@/ui/index.tsx';
import { PersonMenu } from '@/features/safety/PersonMenu.tsx';
import { PlanMedia } from '@/features/stories/PlanMedia.tsx';
import { deadline, fa, joint, pdate } from '@shared/format.ts';
import { WEEKDAY, weekdayOf } from '@shared/rules.ts';
import type { CompanionView, MediaView, PersonMini, PlanView, RatingPage } from '@shared/contract.ts';
import c from './rating.module.css';

const WORD = ['', 'خوب نبود', 'می‌توانست بهتر باشد', 'معمولی بود', 'خوب بود', 'عالی بود'];
type Person = RatingPage['people'][number];

export function RateScreen() {
  const id = useSearchParams().get('id'), { me, ready } = useMe();
  if (!id) return <Screen><Top /><Empty title="برنامه پیدا نشد" /></Screen>;
  if (!ready) return <Screen><Top /><Loading /></Screen>;
  if (!me) return <Screen><Top /><Empty title="وارد نشده‌اید" text="برای امتیاز دادن وارد شوید."><LinkBtn href={`/login/?next=${encodeURIComponent(`/rate/?id=${id}`)}`}>ورود</LinkBtn></Empty></Screen>;
  return <Rate key={id} id={id} />;
}

function Rate({ id }: { id: string }) {
  const g = useGet<RatingPage>(`/plans/${id}/ratings`), plan = useGet<PlanView>(`/plans/${id}`), media = useGet<{ items: MediaView[] }>(`/plans/${id}/media`), comp = useGet<{ items: CompanionView[] }>('/me/companions');
  const [stars, setStars] = useState<Record<string, number>>({}), [text, setText] = useState<Record<string, string>>({}), [phase, setPhase] = useState<'rate' | 'again' | 'done' | null>(null);
  const [busy, setBusy] = useState(''), [err, setErr] = useState(''), [menu, setMenu] = useState<PersonMini | null>(null);
  const page = g.data, v = plan.data?.private, first = page ? (page.people.some((p) => !p.given) ? 'rate' : 'done') : null;
  useEffect(() => { if (first && !phase) setPhase(first); }, [first, phase]);
  if (!page) return <Screen><Top />{g.error ? <Empty title={g.error.code === 'not_now' ? 'برنامه هنوز تمام نشده است' : 'صفحه باز نشد'} text={g.error.code === 'not_now' ? 'امتیاز بعد از پایان برنامه باز می‌شود.' : errorText(g.error)}><Btn k="sec" onClick={() => void g.reload()}>دوباره</Btn></Empty> : <Loading />}</Screen>;

  const open = page.people.filter((p) => !p.given && !p.locked), chosen = open.filter((p) => stars[p.person.id]), late = !!v && !v.can_rate && open.length > 0;
  /* هم‌سفرهای همین برنامه؛ یک و دو ستاره‌ها پیشنهاد نمی‌شوند */
  const low = new Set(page.people.filter((p) => p.given && p.given.stars < 3).map((p) => p.person.id)), here = new Set([v?.host.id, ...(v?.companions ?? []).map((p) => p.id), ...page.people.map((p) => p.person.id)]);
  const again = (comp.data?.items ?? []).filter((x) => here.has(x.person.id) && !low.has(x.person.id)), friend = again.find((x) => x.state === 'yes');
  const photo = media.data?.items.find((m) => m.kind === 'photo'), hero = photo ? fileSrc(photo.url) : asset(page.plan.place_id === 'darakeh' ? '/img/g-darakeh.jpg' : page.plan.activity === 'hike' ? '/img/g-autumn.jpg' : '/img/g-path.jpg');

  async function send() {
    setBusy('send'); setErr('');
    try {
      let last = page!; for (const p of chosen) last = await api<RatingPage>('POST', `/plans/${id}/ratings`, { user_id: p.person.id, stars: stars[p.person.id], text: (text[p.person.id] ?? '').trim() });
      const l = await api<{ items: CompanionView[] }>('GET', '/me/companions'), bad = new Set(last.people.filter((p) => p.given && p.given.stars < 3).map((p) => p.person.id));
      comp.setData(l); g.setData(last); setPhase(l.items.some((x) => here.has(x.person.id) && !bad.has(x.person.id) && x.state !== 'yes') ? 'again' : 'done'); document.querySelector('.scr')?.scrollTo(0, 0);
    } catch (e) { const code = (e as ApiFail).code; setErr(code === 'closed' ? 'مهلت امتیاز دادن به این برنامه تمام شده است.' : errorText(e)); void g.reload(); }
    setBusy('');
  }
  async function add(x: CompanionView) {
    setBusy(x.person.id); setErr('');
    try { const r = await api<{ state: CompanionView['state'] }>('PUT', `/me/companions/${x.person.id}`); if (r.state === 'yes') toast(`${x.person.name} حالا همراه شماست`); await comp.reload(); } catch (e) { setErr(errorText(e)); }
    setBusy('');
  }

  const more = (p: Person) => <button type="button" className={'rd ' + (page.people.length === 1 ? c.more : '')} onClick={() => setMenu(p.person)} aria-label={`گزارش یا مسدود کردن ${p.person.name}`}><Icon n="more" /></button>;
  const form = (p: Person) => { const k = p.person.id, n = p.given?.stars ?? stars[k] ?? 0; return p.locked ? <p className="sub" style={{ marginTop: 8 }}>تا روشن شدن نیامدن، امتیاز شما به هم بسته است.</p> : <>
    <Stars value={n} onChange={p.given || late ? undefined : (s) => setStars({ ...stars, [k]: s })} /><span className={c.word} aria-live="polite">{WORD[n]}</span>
    {p.given ? <p className="fn">{p.given.text ? `«${p.given.text}»` : 'امتیاز ثبت شد'}</p> : n > 0 && <textarea className={`fd ${c.open}`} style={{ background: 'var(--bg)', marginTop: 8, textAlign: 'right' }} maxLength={500} value={text[k] ?? ''} onChange={(e) => setText({ ...text, [k]: e.target.value })} aria-label={`نظر دربارهٔ ${p.person.name}`} placeholder="نظر شما، اختیاری. چه چیزی برای همراه بعدی مفید است؟" />}</>; };
  const role = (p: Person) => (p.role === 'host' ? 'برگزارکننده' : 'همراه');
  const date = `${WEEKDAY[weekdayOf(page.plan.day)]} ${pdate(page.plan.day)}`, top = (h: string, sub = `${page.plan.title}، ${date}`) => <div className={c.hero}><img src={hero} alt="" /><div><h1>{h}</h1><p>{sub}</p></div></div>;
  const state = (x: CompanionView) => (x.state === 'yes' ? 'در «همراه‌های من» است' : x.state === 'sent' ? 'منتظر جواب او' : x.state === 'received' ? 'او شما را اضافه کرده است' : 'در این برنامه با هم بودید');
  const picked = again.some((x) => x.state === 'sent' || x.state === 'yes'), badge = (x: CompanionView) => <span className={`chip ${c.yes}`}><Icon n="ok" />{x.state === 'yes' ? 'همراه شما' : 'فرستاده شد'}</span>;

  if (phase === 'rate') return <><Screen bare float={<BackBtn glass />} cta={open.length > 0 && !late ? <>{err && <p className="err" role="alert" style={{ textAlign: 'center', marginBottom: 8 }}>{err}</p>}<Btn busy={busy === 'send'} disabled={!chosen.length} onClick={() => void send()}>{chosen.length ? 'ثبت امتیاز' : 'ستاره‌ها را انتخاب کنید'}</Btn></> : undefined}>
    {top('این برنامه چطور بود؟')}
    <div className={`pg ${c.rate}`}>
      {page.people.length === 1 ? <div className={c.one}>{more(page.people[0])}<Avatar p={page.people[0].person} big /><h2>{page.people[0].person.name}</h2><span className="fn">{role(page.people[0])}</span>{form(page.people[0])}</div>
        : page.people.map((p, i) => <div className={c.many} key={p.person.id} style={{ animationDelay: `${i * 0.07}s`, marginTop: i ? undefined : 0 }}><div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Avatar p={p.person} /><span className="g"><h3>{p.person.name}</h3><span className="fn">{role(p)}</span></span>{more(p)}</div>{form(p)}</div>)}
      <Msg icon="lock">{late ? 'مهلت امتیاز دادن به این برنامه تمام شده است.' : <>امتیاز و نظرتان پنهان می‌ماند تا هر دو امتیاز بدهید یا سه روز بگذرد. نظر، بدون نام شما نشان داده می‌شود. تا {deadline(page.until)} فرصت دارید.</>}</Msg>
    </div></Screen>
    {menu && <PersonMenu userId={menu.id} name={menu.name} planId={id} onClose={() => { setMenu(null); void g.reload(); }} />}</>;

  if (phase === 'again') return <Screen bare float={<BackBtn glass />} cta={<Btn k={picked ? 'pro' : 'wh'} onClick={() => { setPhase('done'); document.querySelector('.scr')?.scrollTo(0, 0); }}>{picked ? 'ادامه' : 'فعلاً نه'}</Btn>}>
    {top('با چه کسی دوباره می‌روید؟')}
    <div className="pg">{again.length === 1 ? <div className={c.one}><Avatar p={again[0].person} big /><h2>{again[0].person.name}</h2><span className="fn">{state(again[0])}</span><div style={{ marginTop: 16, minHeight: 52, display: 'grid', placeItems: 'center' }}>{again[0].state === 'yes' || again[0].state === 'sent' ? badge(again[0]) : <Btn busy={busy === again[0].person.id} onClick={() => void add(again[0])}>{again[0].state === 'received' ? `قبول همراهی ${again[0].person.name}` : `دوباره با ${again[0].person.name} می‌روم`}</Btn>}</div></div> : <div className="list">{again.map((x) => <div className="row" key={x.person.id} style={{ minHeight: 72 }}><Avatar p={x.person} /><span className="g"><h3>{x.person.name}</h3><span className="fn">{state(x)}</span></span>
      {x.state === 'yes' || x.state === 'sent' ? badge(x) : <button type="button" className="chip on" style={{ height: 44, borderRadius: 22, background: 'var(--fill)' }} disabled={busy === x.person.id} onClick={() => void add(x)}>{x.state === 'received' ? 'قبول' : 'دوباره می‌رویم'}</button>}</div>)}</div>}
      {err && <p className="err" role="alert">{err}</p>}
      <p className="sub" style={{ margin: '14px 4px 0' }}>اگر او هم قبول کند، در «همراه‌های من» می‌ماند و برای برنامهٔ بعدی راحت دعوتش می‌کنید. اگر قبول نکند، به شما گفته نمی‌شود.</p></div></Screen>;

  const rated = page.people.filter((p) => p.given).map((p) => p.person.name), rest = open.length > 0 && !late;
  return <Screen bare float={<BackBtn glass />} cta={friend ? <LinkBtn href={`/new/?with=${friend.person.id}`}>برنامهٔ بعدی با {friend.person.name}</LinkBtn> : <LinkBtn href={`/plan/?id=${id}`} k="wh">دیدن برنامه</LinkBtn>}>
    {top(page.plan.title, date)}
    <div className="pg"><div className={c.one}>{rated.length > 0 ? <><span className={c.tick}><Icon n="ok" /></span><h2>امتیازتان ثبت شد</h2><p className="sub">وقتی {rated.length === 1 ? rated[0] : joint(rated)} هم به شما امتیاز بدهد یا سه روز بگذرد، هر دو دیده می‌شود.</p></> : <><h2>امتیازی برای ثبت نیست</h2><p className="sub">در این برنامه کس دیگری حاضر نبوده یا نیامدنش ثبت شده است.</p></>}
      {rest && <button type="button" className="lk" onClick={() => setPhase('rate')}>امتیاز به {fa(open.length)} نفر دیگر</button>}</div>
      <PlanMedia planId={id} canAdd={!!v?.can_media} />
      {v?.can_media && !media.data?.items.length && <p className="sub" style={{ margin: '12px 4px 0' }}>یک عکس از این روز بگذارید تا برای همراه‌هایتان بماند.</p>}
    </div></Screen>;
}
