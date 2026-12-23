'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Activity, CompanionView, DayPart, Id, Level, PlanInput, PlanPatch, PlanView } from '@shared/contract.ts';
import { ACTIVITY, DAY, EVENT_LEAD_HOURS, EVENT_MAX, HEADLAMP, HOUR, LEVEL, MAX_DAYS, PLAN_MAX, SAFETY, atTehran, dayOf, hourOf, inDark, levelText, lvMin, risky, share, telIn, toEn } from '@shared/rules.ts';
import { PLACES, placeOf } from '@shared/places.ts';
import { dayText, dec, fa, num, toman } from '@shared/format.ts';
import { ApiFail, api, changed, useGet, useMe } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Btn, Chip, Empty, Icon, LinkBtn, Loading, Msg, Screen, Seg, Toggle, Top, closeSheet, toast } from '@/ui/index.tsx';
import { Sheet, Thumb, hh, useLoginHref } from './bits.tsx';

/** صعود تقریبی مسیر رفت، از web/public/map/routes.json (بلندترین نقطه منهای شروع)، گرد به ده متر */
const ASCENT: Record<string, number> = { darakeh: 160, darband: 220, kolakchal: 700, tochal: 460 };
/** طول تقریبی یک دور، از همان فایل */
const LOOP: Record<string, number> = { mellat: 2.1, taleghani: 2.7, laleh: 2.5, pardisan: 7, nahj: 7.1, lake: 6.4, chitgar: 18.8 };
const NEEDS = ['کفش مناسب', 'لباس گرم', 'آب', 'خوراکی', 'زیرانداز', 'عصای کوه'];
const START: Record<DayPart, number> = { dawn: 6, morning: 9, noon: 12, evening: 16, night: 19 };
const DRAFT = 'bia.newplan', BIG = { height: 44, borderRadius: 22 }, HINT = { margin: '8px 4px 0' };

interface F { activity: Activity | null; place: string; day: string; start: number; end: number; meet: string; ascent: string; km: string; level: Level; cap: string; auto: boolean; women: boolean; cost: string; needs: string[]; note: string; ack: number[]; inv: Id[] }
type Field = 'activity' | 'place' | 'day' | 'time' | 'meet' | 'size' | 'level' | 'cap' | 'cost' | 'needs' | 'note' | 'ack';
const blank: F = { activity: null, place: '', day: '', start: 7, end: 10, meet: '', ascent: '', km: '', level: 1, cap: '۴', auto: false, women: false, cost: '', needs: [], note: '', ack: [], inv: [] };
/** null یعنی خالی و NaN یعنی عدد نیست */
const val = (s: string) => { const t = toEn(s).replace(/[٬,،\s]/g, '').replace(/[٫/]/g, '.'); return t === '' ? null : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
const half = (a: number, b: number) => { const o: number[] = []; for (let h = a; h <= b; h += 0.5) o.push(h); return o; };
/** ساعت فعلی برنامه (مثلاً ۱۵:۱۵) هم در فهرست می‌ماند تا ویرایش آن را ناخواسته عوض نکند */
const withOwn = (l: number[], v: number) => (l.includes(v) ? l : [...l, v].sort((a, b) => a - b));

export function PlanForm() {
  const q = useSearchParams(), edit = q.get('edit'), { me, ready } = useMe(), login = useLoginHref();
  const { data: plan, error, reload } = useGet<PlanView>(edit && me ? `/plans/${edit}` : null);
  if (ready && !me) return <Screen><Top title="گذاشتن برنامه" /><Empty title="اول وارد شوید" text="برای گذاشتن برنامه، حساب لازم است تا همراه‌ها بدانند با چه کسی می‌روند."><LinkBtn href={login}>ورود</LinkBtn></Empty></Screen>;
  if (error) return <Screen><Top title="ویرایش برنامه" /><Empty title="برنامه باز نشد" text={errorText(error)}><Btn onClick={() => void reload()}>دوباره امتحان کنید</Btn></Empty></Screen>;
  if (!me || (edit && !plan)) return <Screen><Top /><Loading /></Screen>;
  if (plan && (!plan.hosting || !plan.private || ['running', 'ended', 'cancelled'].includes(plan.state))) return <Screen><Top title="ویرایش برنامه" /><Empty title="این برنامه ویرایش نمی‌شود" text={plan.hosting ? 'برنامه تا پیش از ساعت حرکت قابل ویرایش است.' : 'فقط برگزارکننده برنامه را ویرایش می‌کند.'}><LinkBtn href={`/plan/?id=${plan.id}`}>صفحهٔ برنامه</LinkBtn></Empty></Screen>;
  return <Form key={edit ?? 'new'} plan={plan} />;
}

function fromPlan(p: PlanView): F {
  const v = p.private!;
  return { ...blank, activity: p.activity, place: p.place_id, day: p.day, start: hourOf(v.starts_at), end: hourOf(v.ends_at), meet: v.meet_text, ascent: p.ascent_m == null ? '' : fa(p.ascent_m), km: p.distance_km == null ? '' : dec(p.distance_km), level: p.level,
    cap: fa(p.hosting!.wanted_capacity ?? p.capacity), auto: p.auto_accept, women: p.women_only, cost: p.shared_cost ? fa(p.shared_cost) : '', needs: p.needs.filter((n) => n !== HEADLAMP || !inDark(v.starts_at, v.ends_at)) /* در تاریکی خود فرم آن را برمی‌گرداند */, note: p.note };
}
function fromQuery(q: URLSearchParams, woman: boolean): F {
  const a = q.get('activity'), pl = q.get('place') ?? '', d = q.get('day') ?? '', cap = Number(q.get('capacity')), start = START[q.get('part') as DayPart] ?? 7, t = Date.now() / 1000;
  const f: F = { ...blank, activity: a && a in ACTIVITY ? (a as Activity) : null, place: placeOf(pl) ? pl : '', day: /^\d{4}-\d\d-\d\d$/.test(d) && d >= dayOf(t) && d <= dayOf(t + (MAX_DAYS - 1) * DAY) ? d : '',
    start, end: start + (a === 'run' ? 1 : a === 'walk' ? 2 : 3), women: woman && q.get('women') === '1', inv: q.get('with') ? [q.get('with')!] : [] };
  if (Number.isInteger(cap) && cap >= 1 && cap <= EVENT_MAX) f.cap = fa(cap);
  return { ...f, ascent: f.activity === 'hike' && ASCENT[f.place] ? fa(ASCENT[f.place]) : '' };
}

function Form({ plan }: { plan: PlanView | null }) {
  const me = useMe().me!, q = useSearchParams(), router = useRouter(), taken = plan?.companions_count ?? 0;
  const [first] = useState<F>(() => {
    if (plan) return fromPlan(plan);
    try { const d = sessionStorage.getItem(DRAFT); if (d) { sessionStorage.removeItem(DRAFT); return { ...blank, ...JSON.parse(d) }; } } catch { /* پیش‌نویس خراب کنار می‌رود */ }
    return fromQuery(q, me.gender === 'f');
  });
  const [f, setF] = useState(first), [seen, setSeen] = useState(false), [all, setAll] = useState(false), [busy, setBusy] = useState(false), [fail, setFail] = useState<{ t: string; field?: Field } | null>(null), [pick, setPick] = useState(false), [other, setOther] = useState('');
  const box = useRef<HTMLDivElement>(null), companions = useGet<{ items: CompanionView[] }>(plan ? null : '/me/companions').data?.items.filter((c) => c.state === 'yes') ?? [];
  /* روزی که از قبل انتخاب شده در نوار روزها دیده شود */
  const dayRow = useRef<HTMLDivElement>(null); useEffect(() => { dayRow.current?.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, []);
  const set = (x: Partial<F>) => { setF((o) => ({ ...o, ...x })); setFail(null); };

  const now = Date.now() / 1000, days = useMemo(() => { const d = Array.from({ length: MAX_DAYS }, (_, i) => dayOf(Date.now() / 1000 + i * DAY)); return first.day && !d.includes(first.day) ? [first.day, ...d] : d; }, [first.day]);
  const hike = f.activity === 'hike', up = val(f.ascent), km = val(f.km), cap = val(f.cap) ?? 0, cost = val(f.cost) ?? 0, hours = f.end - f.start;
  const starts = f.day ? atTehran(f.day, f.start) : 0, ends = f.day ? atTehran(f.day, f.end) : 0;
  const min = f.activity ? lvMin(f.activity, hours, up || 0, km || 0) : 1, level = Math.max(f.level, min) as Level, mine = f.activity ? me.levels[f.activity] : undefined;
  const dark = !!f.day && inDark(starts, ends), risk = !!f.activity && !!f.day && risky(f.activity, level, starts, ends), event = cap > PLAN_MAX;
  const moved = !plan || starts !== plan.private!.starts_at || ends !== plan.private!.ends_at;
  /* مثل سرور: در ویرایش فقط وقتی دوباره تأیید می‌خواهد که برنامه تازه پرخطر شده باشد */
  const askAck = risk && !(plan && risky(plan.activity, plan.level, plan.private!.starts_at, plan.private!.ends_at));
  const needs = dark ? [...f.needs.filter((n) => n !== HEADLAMP), HEADLAMP] : f.needs;
  const capWas = plan ? plan.hosting!.wanted_capacity ?? plan.capacity : 0, lead = event && (moved || cap > capWas) && !!f.day && starts - now < EVENT_LEAD_HOURS * HOUR;

  const E: Partial<Record<Field, string>> = {};
  if (!f.activity) E.activity = 'نوع برنامه را انتخاب کنید.';
  if (!f.place) E.place = 'مقصد را انتخاب کنید.';
  if (!f.day) E.day = 'روز را انتخاب کنید.';
  if (moved && f.day && starts <= now) E.time = 'ساعت حرکت گذشته است. ساعت یا روز دیگری را انتخاب کنید.';
  else if (f.end <= f.start) E.time = 'ساعت برگشت باید بعد از ساعت حرکت باشد.';
  if (f.meet.trim().length < 3) E.meet = 'محل قرار را بنویسید، دست‌کم ۳ حرف.';
  if (hike) { if (up == null) E.size = 'صعود را به متر بنویسید. عدد تقریبی هم خوب است.'; else if (!Number.isInteger(up) || up > 5000) E.size = 'صعود را با عدد کامل و تا ۵۰۰۰ متر بنویسید.'; }
  else if (f.activity) { if (km == null) E.size = 'مسافت را به کیلومتر بنویسید.'; else if (!(km > 0 && km <= 100)) E.size = 'مسافت را با عدد، بیشتر از صفر و تا ۱۰۰ کیلومتر، بنویسید.'; }
  if (f.activity && !mine) E.level = `اول سطح خودتان را در ${ACTIVITY[f.activity]} مشخص کنید.`;
  else if (f.activity && mine! < level) E.level = `سطح شما در ${ACTIVITY[f.activity]} ${LEVEL[mine!]} است. سطح برگزارکننده از سطح برنامه کمتر نمی‌شود.`;
  if (!Number.isInteger(cap) || cap < 1 || cap > EVENT_MAX) E.cap = 'تعداد همراه‌ها از ۱ تا ۱۰۰ نفر است.';
  else if (cap < taken) E.cap = `الان ${fa(taken)} همراه دارید و ظرفیت از این کمتر نمی‌شود.`;
  else if (lead) E.cap = 'رویداد دست‌کم ۴۸ ساعت پیش از حرکت ثبت می‌شود. روز دورتری انتخاب کنید یا ظرفیت را تا ۱۰ نفر کم کنید.';
  if (!Number.isInteger(cost)) E.cost = 'مبلغ را فقط با عدد کامل بنویسید. مثلاً ۶۰۰ یعنی ۶۰۰ هزار تومان.'; else if (cost > 20000) E.cost = 'مبلغ تا ۲۰ میلیون تومان است. به هزار تومان بنویسید.';
  if (needs.some(telIn)) E.needs = 'شمارهٔ تلفن را از وسایل بردارید.'; else if (needs.length > 20) E.needs = 'فهرست تا ۲۰ وسیله جا دارد.';
  if (telIn(f.note)) E.note = 'شمارهٔ تلفن را از توضیح بردارید.';
  if (askAck && f.ack.length < SAFETY.length) E.ack = 'هر سه مورد را تأیید کنید.';
  /* مقدار غلط همان لحظه گفته می‌شود؛ جای خالی فقط بعد از زدن دکمه */
  const early: Partial<Record<Field, boolean>> = { time: true, size: hike ? up != null : km != null, level: true, cap: f.cap !== '', cost: true, needs: true, note: true, meet: seen };
  const err = (k: Field) => { const t = fail?.field === k ? fail.t : all || early[k] ? E[k] : ''; return t ? <p className="err" role="alert">{t}</p> : null; };
  const bad = Object.keys(E).length;

  const choose = (a: Activity) => set({ activity: a, ascent: a === 'hike' && !f.ascent && ASCENT[f.place] ? fa(ASCENT[f.place]) : f.ascent });
  /* پیشنهاد صعود فقط جای پیشنهاد قبلی یا جای خالی می‌نشیند، نه عددی که خود کاربر نوشته */
  const place = (id: string) => { const old = ASCENT[f.place]; set({ place: id, ascent: f.ascent === '' || (old && up === old) ? (ASCENT[id] ? fa(ASCENT[id]) : '') : f.ascent }); closeSheet(); };
  const more = other.trim();
  const addOther = () => { if (more && !f.needs.includes(more)) set({ needs: [...f.needs, more] }); setOther(''); };
  const flip = (n: string) => set({ needs: f.needs.includes(n) ? f.needs.filter((x) => x !== n) : [...f.needs, n] });
  const toFirst = () => setTimeout(() => box.current?.querySelector('.err')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);

  async function send() {
    if (busy) return;
    if (bad) { setAll(true); return void toFirst(); }
    setBusy(true); setFail(null);
    /* وسیله‌ای که نوشته شده ولی «افزودن» نخورده جا نمی‌ماند */
    const list = more && !needs.includes(more) ? [...needs, more] : needs;
    const body: PlanInput = { activity: f.activity!, place_id: f.place, meet_text: f.meet.trim(), starts_at: starts, ends_at: ends, level, ...(hike ? { ascent_m: up } : { distance_km: km }), capacity: cap, auto_accept: event && f.auto, women_only: f.women, shared_cost: cost, needs: list, note: f.note.trim(), invite_ids: f.inv.filter((i) => i !== me.id), ...(risk ? { safety_ack: true } : {}) };
    try {
      let id = plan?.id;
      if (plan) {
        const { activity: _a, place_id: _p, women_only: _w, invite_ids: _i, ...rest } = body, patch: PlanPatch = rest;
        if (!askAck) delete patch.safety_ack;
        await api('PATCH', `/plans/${plan.id}`, patch); toast(plan.state === 'returned' ? (event ? 'دوباره برای تأیید فرستاده شد' : 'برنامه روی نقشه است') : 'تغییرها ذخیره شد');
      } else { id = (await api<PlanView>('POST', '/plans', body)).id; toast(event ? 'ثبت شد. تیم «بیا» تا ۲۴ ساعت آن را می‌بیند' : 'برنامهٔ شما روی نقشه است'); }
      changed(); router.replace(`/plan/?id=${id}`);
    } catch (e) {
      const x = e as ApiFail, byCode: Record<string, Field> = { overlap: 'time', level_too_low: 'level', below_host_level: 'level', profile_incomplete: 'level', event_too_soon: 'cap', below_members: 'cap', safety_ack: 'ack', phone_in_text: x.detail?.field === 'needs' ? 'needs' : 'note' };
      const byField: Record<string, Field> = { starts_at: 'time', ends_at: 'time', meet_text: 'meet', ascent_m: 'size', distance_km: 'size', capacity: 'cap', shared_cost: 'cost', needs: 'needs', note: 'note', level: 'level' };
      setFail({ t: x.code === 'women_only' ? 'این برنامه فقط برای خانم‌هاست و یکی از دعوت‌ها با آن جور نیست. دعوت‌ها را عوض کنید.' : errorText(e), field: x.code === 'bad_input' ? byField[x.detail?.field] : byCode[x.code] }); setBusy(false); toFirst();
    }
  }

  const pl = placeOf(f.place), per = share(cost, cap + 1), order = [...PLACES].sort((a, b) => (f.activity ? +(b.mountain === hike) - +(a.mountain === hike) : 0));
  const under = fail && !fail.field ? <span style={{ color: '#B3261E' }}>{fail.t}</span> : all && bad ? `${fa(bad)} مورد مانده که کنار خودش نوشته شده است` : plan ? 'تغییرها به همراه‌ها خبر داده می‌شود' : event ? 'بعد از تأیید تیم «بیا» روی نقشه می‌آید' : 'درخواست‌ها را خودتان قبول می‌کنید';

  return <><Screen cta={<><p className="fn" aria-live="polite">{under}</p><Btn busy={busy} onClick={() => void send()}>{plan ? (plan.state === 'returned' ? 'فرستادن دوباره' : 'ذخیرهٔ تغییرها') : event ? 'فرستادن برای تأیید' : 'گذاشتن روی نقشه'}</Btn></>}>
    <Top /><div ref={box} style={{ paddingBottom: 32 }}>
      <h1>{plan ? 'ویرایش برنامه' : 'گذاشتن برنامه'}</h1>
      {plan?.state === 'returned' && plan.hosting!.review_note && <Msg icon="flag">تیم «بیا» نوشته است: {plan.hosting!.review_note}</Msg>}
      {plan ? <div className="list" style={{ marginTop: 12 }}><div className="row"><Thumb placeId={f.place} /><span className="g"><h3>{plan.title}</h3><span className="fn">{plan.women_only ? 'فقط خانم‌ها. ' : ''}مقصد و نوع فعالیت بعد از ثبت عوض نمی‌شود</span></span></div></div> : <>
        <p className="q">چه برنامه‌ای؟</p>
        <div className="sg" style={{ marginTop: 0 }}>{(Object.keys(ACTIVITY) as Activity[]).map((a) => <button type="button" key={a} className={f.activity === a ? 'on' : ''} aria-pressed={f.activity === a} style={{ color: a === 'hike' ? 'var(--n)' : 'var(--c)' }} onClick={() => choose(a)}><Icon n={a} /><span style={{ color: f.activity === a ? undefined : 'var(--l)' }}>{ACTIVITY[a]}</span></button>)}</div>{err('activity')}
        <p className="q">کجا؟</p>
        <div className="list"><button type="button" className="row" onClick={() => setPick(true)}>{pl ? <Thumb placeId={pl.id} /> : <Icon n="pin" />}<span className="g"><h3>{pl ? pl.name : 'انتخاب مقصد'}</h3>{pl && <span className="fn">{pl.about}</span>}</span><Icon n="chev" c="chv" /></button></div>{err('place')}
      </>}

      <p className="q">چه روزی؟</p>
      <div ref={dayRow} className="hs" style={{ margin: '0 -16px', padding: '0 16px' }}>{days.map((d) => <Chip key={d} style={BIG} on={f.day === d} onClick={() => set({ day: d })}>{dayText(d)}</Chip>)}</div>{err('day')}
      <div className="ct" style={{ marginTop: 20 }}>
        <label><span className="q" style={{ display: 'block', marginTop: 0 }}>ساعت حرکت</span><select className="fd" value={f.start} onChange={(e) => { const s = Number(e.target.value); set({ start: s, end: Math.min(23.5, s + hours) }); }}>{withOwn(half(4, 22.5), f.start).map((h) => <option key={h} value={h}>{hh(h)}</option>)}</select></label>
        <label><span className="q" style={{ display: 'block', marginTop: 0 }}>ساعت برگشت</span><select className="fd" value={f.end} onChange={(e) => set({ end: Number(e.target.value) })}>{withOwn(half(Math.floor(f.start * 2) / 2 + 0.5, 23.5), f.end).map((h) => <option key={h} value={h}>{hh(h)}</option>)}</select></label>
      </div>{err('time')}
      <p className="fn" style={HINT}>برگشت همان روز است. ساعت دقیق را فقط همراه‌های پذیرفته‌شده می‌بینند.</p>
      <label><span className="q" style={{ display: 'block' }}>محل قرار</span><input className="fd" value={f.meet} maxLength={120} placeholder="مثلاً میدان درکه، کنار تاکسی‌ها" onChange={(e) => set({ meet: e.target.value })} onBlur={() => f.meet && setSeen(true)} /></label>{err('meet')}
      <p className="fn" style={HINT}>محل قرار هم فقط بعد از قبول شدن دیده می‌شود. جای شلوغ و روشن بهتر است.</p>

      {f.activity && <>
        <label><span className="q" style={{ display: 'block' }}>{hike ? 'صعود، به متر' : 'مسافت، به کیلومتر'}</span><input className="fd" inputMode={hike ? 'numeric' : 'decimal'} value={hike ? f.ascent : f.km} placeholder={hike ? 'مثلاً ۴۵۰' : 'مثلاً ۵'} onChange={(e) => set(hike ? { ascent: e.target.value } : { km: e.target.value })} /></label>{err('size')}
        <p className="fn" style={HINT}>{hike ? (ASCENT[f.place] ? `مسیر ${pl!.name} روی نقشه حدود ${num(ASCENT[f.place])} متر صعود دارد. اگر بالاتر یا کوتاه‌تر می‌روید، عدد خودتان را بنویسید.` : 'از شروع تا بالاترین نقطه؛ عدد تقریبی کافی است.') : LOOP[f.place] ? `یک دور ${pl!.name} حدود ${dec(LOOP[f.place])} کیلومتر است.` : 'عدد تقریبی کافی است.'}</p>
        <p className="q">سطح</p>
        <Seg items={([1, 2, 3] as Level[]).map((l) => [l, LEVEL[l]] as [Level, string])} value={level} onChange={(l) => { set({ level: l }); if (l < min) toast(`با این مدت و ${hike ? 'صعود' : 'مسافت'}، سطح از ${LEVEL[min]} کمتر نمی‌شود`); }} />
        <p className="fn" style={HINT}>{LEVEL[level]}: {levelText(f.activity, level)}</p>
        {min > f.level && <Msg icon="lvl">{hike ? `با ${dec(hours)} ساعت و ${num(up || 0)} متر صعود` : `با ${dec(km || 0)} کیلومتر`}، سطح برنامه دست‌کم {LEVEL[min]} است و روی {LEVEL[min]} گذاشته شد.</Msg>}
        {err('level')}{E.level && <Link className="lk" style={{ marginInlineStart: 4 }} href="/setup/?edit=1" onClick={() => { if (!plan) sessionStorage.setItem(DRAFT, JSON.stringify(f)); }}>{mine ? 'عوض کردن سطح من' : 'مشخص کردن سطح من'}</Link>}
      </>}

      <p className="q">چند همراه؟</p>
      <div className="list">
        <div className="row"><span className="g">تعداد همراه‌ها<span className="fn" style={{ display: 'block' }}>بدون خود شما، از ۱ تا ۱۰۰ نفر</span></span><span className="stp"><button type="button" aria-label="یک نفر بیشتر" disabled={cap >= EVENT_MAX} onClick={() => set({ cap: fa(Math.min(EVENT_MAX, (cap || 0) + 1)) })}><Icon n="plus" /></button><input aria-label="تعداد همراه‌ها" inputMode="numeric" value={f.cap} onChange={(e) => set({ cap: fa(toEn(e.target.value).replace(/\D/g, '').slice(0, 3)) })} style={{ width: 48, height: 44, textAlign: 'center', fontWeight: 600, borderRadius: 12 }} /><button type="button" aria-label="یک نفر کمتر" disabled={!(cap > 1)} onClick={() => set({ cap: fa(Math.max(1, cap - 1)) })}><Icon n="min" /></button></span></div>
        {event && <div className="row"><span className="g">قبول کردن خودکار<span className="fn" style={{ display: 'block' }}>هر درخواست تا پر شدن ظرفیت، همان لحظه قبول می‌شود</span></span><Toggle on={f.auto} onChange={(auto) => set({ auto })} label="قبول کردن خودکار" /></div>}
        {!plan && me.gender === 'f' && <div className="row"><span className="g">فقط خانم‌ها<span className="fn" style={{ display: 'block' }}>فقط حساب‌های خانم این برنامه را می‌بینند</span></span><Toggle on={f.women} onChange={(women) => set({ women })} label="فقط خانم‌ها" /></div>}
      </div>{err('cap')}
      {event && <Msg>بیشتر از ۱۰ همراه یعنی رویداد. {plan && plan.state !== 'returned' && plan.state !== 'waiting_review' ? 'تا وقتی تیم «بیا» ظرفیت تازه را تأیید نکرده، ظرفیت قبلی می‌ماند.' : 'تیم «بیا» آن را پیش از انتشار و تا ۲۴ ساعت می‌بیند و تا تأیید نشود روی نقشه نمی‌آید.'} برای همین دست‌کم ۴۸ ساعت پیش از حرکت ثبت می‌شود.</Msg>}
      {!plan && companions.length > 0 && <><p className="q">از همراه‌هایتان دعوت می‌کنید؟</p><div className="wr">{companions.map(({ person: c }) => <Chip key={c.id} style={BIG} on={f.inv.includes(c.id)} onClick={() => set({ inv: f.inv.includes(c.id) ? f.inv.filter((x) => x !== c.id) : [...f.inv, c.id] })}>{c.name}</Chip>)}</div><p className="fn" style={HINT}>دعوت جا نگه نمی‌دارد؛ هر کس زودتر قبول کند، جا برای اوست.</p></>}

      <label><span className="q" style={{ display: 'block' }}>هزینهٔ مشترک، به هزار تومان</span><input className="fd" inputMode="numeric" value={f.cost} placeholder="اگر هزینه‌ای نیست، خالی بگذارید" onChange={(e) => set({ cost: e.target.value })} /></label>{err('cost')}
      {!E.cost && <p className="fn" style={HINT}>{cost && !E.cap ? `جمع ${toman(cost)}. اگر ظرفیت پر شود، با خود شما ${fa(cap + 1)} نفر، نفری ${per.exact ? '' : 'حدود '}${toman(per.value)}.` : 'بین همهٔ حاضران، با خود شما، تقسیم می‌شود. مثلاً ۶۰۰ یعنی ۶۰۰ هزار تومان.'}</p>}

      <p className="q">چه چیزی همراه بیاورند؟</p>
      <div className="wr">{[...new Set([...NEEDS, ...f.needs.filter((n) => n !== HEADLAMP)])].map((n) => <Chip key={n} style={BIG} on={f.needs.includes(n)} onClick={() => flip(n)}>{n}</Chip>)}<Chip style={BIG} on={needs.includes(HEADLAMP)} onClick={() => (dark ? toast('بخشی از برنامه در تاریکی است و چراغ پیشانی لازم است') : flip(HEADLAMP))}>{HEADLAMP}</Chip></div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}><input className="fd g" value={other} maxLength={60} placeholder="وسیلهٔ دیگر" aria-label="وسیلهٔ دیگر" onChange={(e) => setOther(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOther(); } }} /><Btn k="sec" style={{ width: 96, height: 48, flex: 'none' }} disabled={!more} onClick={addOther}>افزودن</Btn></div>{err('needs')}
      {dark && <Msg icon="clock">بخشی از برنامه پیش از طلوع یا بعد از غروب است؛ چراغ پیشانی به وسایل اضافه شد.</Msg>}

      <label><span className="q" style={{ display: 'block' }}>توضیح کوتاه</span><textarea className="fd" maxLength={300} value={f.note} placeholder="مثلاً آرام می‌رویم و در راه یک بار برای چای می‌ایستیم" onChange={(e) => set({ note: e.target.value })} /></label>{err('note')}
      <p className="fn" style={{ ...HINT, display: 'flex', gap: 12 }}><span className="g">همه این را می‌بینند. شمارهٔ تلفن و محل یا ساعت دقیق قرار را ننویسید.</span><span>{fa(f.note.length)} از ۳۰۰</span></p>

      {askAck && <><p className="q">ایمنی این برنامه</p><Msg>{dark && level === 3 ? 'برنامه سنگین است و بخشی از آن در تاریکی است.' : dark ? 'بخشی از برنامه در تاریکی است.' : 'سطح برنامه سنگین است.'} پیش از ثبت، این سه مورد را تأیید کنید.</Msg><div className="list" style={{ marginTop: 10 }}>{SAFETY.map((t, i) => { const on = f.ack.includes(i); return <button type="button" key={t} role="checkbox" aria-checked={on} className={'row' + (on ? ' on' : '')} onClick={() => set({ ack: on ? f.ack.filter((x) => x !== i) : [...f.ack, i] })}><span className="g">{t}</span><span className="ck"><Icon n="ok" /></span></button>; })}</div>{err('ack')}</>}
      {!plan && <p className="fn" style={{ margin: '20px 4px 0' }}>عکس‌های مسیر را بعد از ثبت، در صفحهٔ برنامه اضافه کنید.</p>}
    </div>
  </Screen>
    {pick && <Sheet title="مقصد" onClose={() => setPick(false)}><div className="list">{order.map((x) => <button type="button" key={x.id} className="row" aria-pressed={x.id === f.place} onClick={() => place(x.id)}><Thumb placeId={x.id} /><span className="g"><h3>{x.name}</h3><span className="fn">{x.about}</span></span>{x.id === f.place && <Icon n="ok" />}</button>)}</div></Sheet>}
  </>;
}
