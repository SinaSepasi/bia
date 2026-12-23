'use client';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Activity, Answers, Level, Me, ProfileInput } from '@shared/contract.ts';
import { ACTIVITY, INTERESTS, LEVEL, LEVEL_CITY, LEVEL_HIKE, QUESTIONS, WEEKDAY } from '@shared/rules.ts';
import { PLACES } from '@shared/places.ts';
import { api, refreshMe, setMe, token, useMe, type ApiFail } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Chip, Icon, Loading, Screen, Seg, Top, toast, useBack } from '@/ui/index.tsx';
import { ACTS, ErrorBox } from './parts.tsx';
import { WEEK, markSeen, readLocal, safeNext, shrink, writeLocal } from './profile.ts';
const NONE: Answers = [null, null, null];
const defs = (d: string[]) => [1, 2, 3].map((i) => `${LEVEL[i]} ${d[i]}`).join('، ');
export function Setup() {
  const { me, ready } = useMe(), edit = useSearchParams().get('edit') === '1', [local, setLocal] = useState<ProfileInput | null>(null);
  useEffect(() => setLocal(readLocal() ?? {}), []);
  if (!ready || !local) return <Screen><Top /><Loading /></Screen>;
  if (!me && token()) return <Screen><Top /><ErrorBox e={{ code: 'offline' }} retry={() => void refreshMe()} /></Screen>;
  return <Form key={me?.id ?? 'local'} me={me} first={me ?? local} edit={edit} />;
}
function Form({ me, first, edit }: { me: Me | null; first: ProfileInput | Me; edit: boolean }) {
  const r = useRouter(), back = useBack(), next = safeNext(useSearchParams().get('next'));
  const [name, setName] = useState(me?.name ?? ''), [job, setJob] = useState(first.job ?? ''), [area, setArea] = useState(first.neighborhood ?? '');
  const [levels, setLevels] = useState(first.levels ?? {}), [days, setDays] = useState(first.free_days ?? []), [places, setPlaces] = useState(first.places ?? []);
  const [answers, setAnswers] = useState<Answers>(first.answers ?? NONE), [ints, setInts] = useState(first.interests ?? []);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const flip = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  const level = (a: Activity, v: Level) => setLevels((o) => { const n = { ...o }; if (n[a] === v) delete n[a]; else n[a] = v; return n; });
  const save = async () => {
    const p: ProfileInput = { levels, free_days: days, places, answers, interests: ints, job: job.trim() || null, neighborhood: area.trim() || null };
    if (me && edit) { p.first_name = name.trim(); if (p.first_name.length < 2) return setErr('اسم دست‌کم دو حرف باشد.'); }
    setErr('');
    if (me) {
      setBusy(true);
      try { setMe(await api<Me>('PATCH', '/me', p)); } catch (e) { setBusy(false); return setErr(errorText(e as ApiFail)); }
    } else writeLocal(p);
    markSeen();
    if (edit) { toast('پروفایل ذخیره شد'); back(); } else r.replace(next ?? '/');
  };
  return <Screen cta={<>{err && <p className="err" role="alert" style={{ textAlign: 'center', margin: '0 0 8px' }}>{err}</p>}<Btn busy={busy} onClick={save}>{edit ? 'ذخیره' : next ? 'ذخیره و ادامه' : 'دیدن برنامه‌ها'}</Btn></>}>
    <Top /><h1>{edit ? 'ویرایش پروفایل' : 'چند سؤال برای پیدا کردن همراه'}</h1>
    <p className="sub">جواب‌ها در پروفایل شما دیده می‌شود و هر وقت بخواهید عوضشان می‌کنید.{edit ? '' : ' هر کدام را نخواستید خالی بگذارید.'}</p>
    {edit && me && <><Photo me={me} /><input className="fd" style={{ marginTop: 10 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم کوچک" aria-label="اسم کوچک" maxLength={24} autoComplete="given-name" /></>}
    <p className="q">سطح شما</p>
    <div className="list">{ACTS.map((a) => <div className="row" key={a}><Icon n={a} /><span className="g">{ACTIVITY[a]}</span><Seg<Level> width={204} value={levels[a]} onChange={(v) => level(a, v)} items={[[1, LEVEL[1]], [2, LEVEL[2]], [3, LEVEL[3]]]} /></div>)}</div>
    <p className="fn" style={{ margin: '10px 4px 0' }}>کوه‌پیمایی: {defs(LEVEL_HIKE)}.<br />پیاده‌روی و دویدن: {defs(LEVEL_CITY)}.</p>
    <p className="q">روزهای آزاد</p><div className="wr">{WEEK.map((d) => <Chip key={d} on={days.includes(d)} onClick={() => setDays(flip(days, d))}>{WEEKDAY[d]}</Chip>)}</div>
    <p className="q">معمولاً کجا می‌روید؟</p><div className="wr">{PLACES.map((p) => <Chip key={p.id} on={places.includes(p.id)} onClick={() => setPlaces(flip(places, p.id))}>{p.name}</Chip>)}</div>
    {QUESTIONS.map((q, i) => <div key={i}><p className="q">{q.q}</p><div className="wr">{q.a.map((t, j) => <Chip key={j} on={answers[i] === j} onClick={() => setAnswers(answers.map((x, k) => (k === i ? (x === j ? null : j) : x)) as Answers)}>{t}</Chip>)}</div></div>)}
    <p className="q">علاقه‌ها</p><div className="wr">{INTERESTS.map((t) => <Chip key={t} on={ints.includes(t)} onClick={() => setInts(flip(ints, t))}>{t}</Chip>)}</div>
    <p className="q">شغل و محله</p>
    <input className="fd" value={job} onChange={(e) => setJob(e.target.value)} placeholder="شغل، اختیاری" aria-label="شغل، اختیاری" maxLength={40} />
    <input className="fd" style={{ marginTop: 10 }} value={area} onChange={(e) => setArea(e.target.value)} placeholder="محله، اختیاری" aria-label="محله، اختیاری" maxLength={40} />
    <p className="fn" style={{ margin: '8px 4px 24px' }}>سن دقیق، شغل، محله، روزهای آزاد و جاهای همیشگی را همه نمی‌بینند؛ فقط برگزارکننده‌ای که به او درخواست داده‌اید و همراه‌هایی که خودتان قبول کرده‌اید.</p>
  </Screen>;
}
function Photo({ me }: { me: Me }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const go = async (f: () => Promise<Me>, done: string) => { setBusy(true); setErr(''); try { setMe(await f()); toast(done); } catch (e) { setErr((e as ApiFail).code ? errorText(e) : 'این عکس باز نشد. یک عکس دیگر انتخاب کنید.'); } setBusy(false); };
  return <><div className="list" style={{ marginTop: 16 }}>
    <label className="row" style={{ cursor: 'pointer', position: 'relative' }} aria-busy={busy}><Avatar p={me} /><span className="g">عکس شما</span><span className="lk">{busy ? 'کمی صبر کنید' : me.photo ? 'عوض کردن' : 'انتخاب عکس'}</span>
      <input type="file" accept="image/*" aria-label="انتخاب عکس پروفایل" disabled={busy} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void go(async () => api<Me>('PUT', '/me/photo', await shrink(f)), 'عکس ذخیره شد'); }} /></label>
    {me.photo && <button type="button" className="row" disabled={busy} onClick={() => void go(() => api<Me>('DELETE', '/me/photo'), 'عکس برداشته شد')}><Icon n="x" /><span className="g">برداشتن عکس</span></button>}
  </div>{err && <p className="err" role="alert">{err}</p>}</>;
}
