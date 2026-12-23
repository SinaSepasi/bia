'use client';
import { useRef, useState, type ReactNode } from 'react';
import { api, useGet, useMe } from '@/lib/api.ts';
import type { ApiFail } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Empty, Head, Icon, LinkBtn, Loading, Msg, Screen, Seg, Sheet, Top, closeSheet, toast } from '@/ui/index.tsx';
import { REASON } from '@/features/safety/PersonMenu.tsx';
import { Portal, useSteps } from '@/features/safety/overlay.tsx';
import { deadline, fa, joint, num, pdate } from '@shared/format.ts';
import { dayOf } from '@shared/rules.ts';
import type { Gender, OpQueue, OpStats, ThreadView } from '@shared/contract.ts';

type Ev = OpQueue['events'][number]; type Rep = OpQueue['reports'][number]; type User = OpQueue['users'][number]; type Code = OpQueue['codes'][number];
type Open = { k: 'event'; x: Ev } | { k: 'report'; x: Rep } | { k: 'user'; x: User } | { k: 'code' } | { k: 'void'; x: Code };
const opError = (e: unknown) => { const f = e as ApiFail; return f.code === 'closed' ? 'ساعت حرکت این برنامه گذشته یا برنامه لغو شده است.' : f.code === 'not_pending' ? 'این رویداد قبلاً جواب گرفته است.' : f.code === 'forbidden' ? 'این کار روی حساب خودتان ممکن نیست.' : errorText(e); };
/** یک کار: دکمه مشغول می‌شود، خطا نشان داده می‌شود و بعد فهرست تازه می‌شود */
function useRun(done: () => void) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  return { busy, err: err && <p className="err" role="alert">{err}</p>, clear: () => setErr(''),
    run: async (f: () => Promise<unknown>, t?: string) => { setBusy(true); setErr(''); try { await f(); if (t) toast(t); done(); return true; } catch (e) { setErr(opError(e)); return false; } finally { setBusy(false); } } };
}
const Due = ({ at }: { at: number }) => { const late = at < Date.now() / 1000; return <span className="fn" style={{ color: late ? '#C4161C' : '#8A5200', fontWeight: 600 }}>{late ? 'مهلت گذشته، ' : 'تا '}{deadline(at)}</span>; };
const None = ({ children }: { children: ReactNode }) => <div className="bl" style={{ marginTop: 0 }}><p className="sub">{children}</p></div>;

export function OperatorScreen() {
  const { me, ready } = useMe();
  if (!ready) return <Screen><Top /><Loading /></Screen>;
  if (!me?.is_operator) return <Screen><Top /><Empty title="این صفحه پیدا نشد"><LinkBtn href="/" k="sec">رفتن به نقشه</LinkBtn></Empty></Screen>;
  return <Desk mine={me.id} />;
}

function Desk({ mine }: { mine: string }) {
  const q = useGet<OpQueue>('/op/queue'), stats = useGet<OpStats>('/op/stats');
  const [tab, setTab] = useState<'wait' | 'codes' | 'users' | 'stats'>('wait'), [open, setOpen] = useState<Open | null>(null), [find, setFind] = useState('');
  const again = () => { void q.reload(); void stats.reload(); }, shut = () => setOpen(null), d = q.data, s = stats.data;
  const users = (d?.users ?? []).filter((u) => u.name.includes(find.trim()));
  return <><Screen><Top title="اپراتور" />
    <Seg items={[['wait', d ? `منتظر ${fa(d.events.length + d.reports.length)}` : 'منتظر'], ['codes', 'کدها'], ['users', 'کاربرها'], ['stats', 'شمارش']]} value={tab} onChange={setTab} />
    {q.error ? <Empty title="گرفته نشد" text={errorText(q.error)}><Btn k="sec" onClick={again}>دوباره</Btn></Empty> : !d ? <Loading /> : <>
      {tab === 'wait' && <>
        <Head t="گزارش‌ها" />
        {d.reports.length ? <div className="list">{d.reports.map((r) => <button type="button" className="row" key={r.id} onClick={() => setOpen({ k: 'report', x: r })}><Avatar p={r.about} /><span className="g"><h3>{r.about.name}</h3><span className="fn" style={{ display: 'block' }}>{REASON[r.reason]}{r.reporters_count > 1 ? `، ${fa(r.reporters_count)} گزارش‌دهنده` : ''}</span><Due at={r.due_at} /></span><Icon n="chev" c="chv" /></button>)}</div> : <None>گزارشی منتظر نیست.</None>}
        <Head t="رویدادها" />
        {d.events.length ? <div className="list">{d.events.map((e) => <button type="button" className="row" key={e.plan.id} onClick={() => setOpen({ k: 'event', x: e })}><Avatar p={e.plan.host} /><span className="g"><h3>{e.plan.title}</h3><span className="fn" style={{ display: 'block' }}>{e.host_name}، تا {fa(e.wanted)} همراه</span><Due at={e.due_at} /></span><Icon n="chev" c="chv" /></button>)}</div> : <None>رویدادی منتظر نیست.</None>}
      </>}
      {tab === 'codes' && <>
        <Btn style={{ marginTop: 14 }} onClick={() => setOpen({ k: 'code' })}><Icon n="plus" />کد دعوت تازه</Btn>
        <Head t="کدهای دعوت" note={`${num(d.codes.length)} کد`} />
        {d.codes.length ? <div className="list">{d.codes.map((c) => <div className="row" key={c.id}><span className="g"><h3>{c.user?.name ?? c.issued_to ?? 'بدون نام'}</h3><span className="fn">{c.void_at ? 'باطل شده' : c.user ? 'استفاده شده' : 'هنوز استفاده نشده'}، {pdate(dayOf(c.created_at))}</span></span>{!c.void_at && c.user?.id !== mine && <button type="button" className="lk" onClick={() => setOpen({ k: 'void', x: c })} aria-label={`باطل کردن کد ${c.user?.name ?? c.issued_to ?? 'بدون نام'}`}>باطل کردن</button>}</div>)}</div> : <None>هنوز کدی ساخته نشده است.</None>}
      </>}
      {tab === 'users' && <>
        <input className="fd" style={{ marginTop: 14 }} value={find} onChange={(e) => setFind(e.target.value)} placeholder="جست‌وجوی نام" aria-label="جست‌وجوی نام کاربر" />
        <Head t="کاربرها" note={`${num(users.length)} نفر`} />
        {users.length ? <div className="list">{users.map((u) => { const c = <span className="g"><h3>{u.name}</h3><span className="fn">{u.erased ? 'اطلاعات پاک شده' : `${u.gender === 'f' ? 'خانم' : 'آقا'}${u.closed ? '، حساب بسته' : ''}${u.id === mine ? '، خود شما' : ''}`}</span></span>; return u.erased ? <div className="row" key={u.id}>{c}</div> : <button type="button" className="row" key={u.id} onClick={() => setOpen({ k: 'user', x: u })}>{c}<Icon n="chev" c="chv" /></button>; })}</div> : <None>کسی با این نام پیدا نشد.</None>}
      </>}
      {tab === 'stats' && (s ? <div className="list" style={{ marginTop: 14 }}>{([['کاربر', s.users], ['برنامه', s.plans], ['درخواست', s.requests], ['درخواست قبول‌شده', s.accepted], ['به سقف درخواست هفته رسیده‌اند', s.hit_request_cap], ['به سقف پیام پیش از قبول رسیده‌اند', s.hit_message_cap]] as const).map(([t, n]) => <div className="row" key={t}><span className="g">{t}</span><span className="v" style={{ fontSize: 20 }}>{num(n)}</span></div>)}</div> : stats.error ? <None>{errorText(stats.error)}</None> : <Loading />)}
    </>}
  </Screen>
    {open?.k === 'event' && <EventSheet e={open.x} done={again} onClose={shut} />}
    {open?.k === 'report' && <ReportSheet r={open.x} mine={mine} done={again} onClose={shut} />}
    {open?.k === 'user' && <UserSheet u={open.x} mine={mine} done={again} onClose={shut} />}
    {open?.k === 'code' && <CodeSheet done={again} onClose={shut} />}
    {open?.k === 'void' && <VoidSheet c={open.x} done={again} onClose={shut} />}
  </>;
}

const Fact = ({ t, children }: { t: string; children: ReactNode }) => <div className="row" style={{ minHeight: 48, alignItems: 'flex-start' }}><span className="fn" style={{ width: 84, flex: 'none', lineHeight: '24px' }}>{t}</span><span className="g" style={{ overflowWrap: 'anywhere' }}>{children}</span></div>;

function EventSheet({ e, done, onClose }: { e: Ev; done: () => void; onClose: () => void }) {
  const s = useSteps<'see' | 'back'>('see', onClose), { busy, err, run } = useRun(done), [note, setNote] = useState(''), ok = note.trim().length > 2;
  const act = async (path: string, body: unknown, t: string) => { if (await run(() => api('POST', `/op/plans/${e.plan.id}/${path}`, body), t)) s.close(); };
  return <Portal><Sheet title={s.step === 'see' ? e.plan.title : 'برگرداندن برای اصلاح'} onClose={s.pop}>
    {s.step === 'see' ? <><div className="list"><Fact t="برگزارکننده">{e.host_name}</Fact><Fact t="حرکت">{deadline(e.starts_at)}</Fact><Fact t="محل قرار">{e.meet_text}</Fact><Fact t="ظرفیت">{fa(e.wanted)} همراه{e.plan.state !== 'waiting_review' ? `، الان ${fa(e.plan.capacity)}` : ''}</Fact><Fact t="قبول کردن">{e.plan.auto_accept ? 'خودکار تا پر شدن' : 'با برگزارکننده'}</Fact>{e.plan.women_only && <Fact t="ویژه">فقط خانم‌ها</Fact>}<Fact t="مهلت"><Due at={e.due_at} /></Fact></div>{err}
      <Btn busy={busy} onClick={() => void act('approve', {}, 'رویداد منتشر شد')}>تأیید و انتشار</Btn><Btn k="wh" onClick={() => s.go('back')}>برگرداندن با دلیل</Btn></>
      : <><p className="sub">برگزارکننده این متن را می‌بیند و برنامه را اصلاح می‌کند.</p><textarea className="fd" maxLength={300} value={note} onChange={(x) => setNote(x.target.value)} placeholder="چه چیزی باید اصلاح شود؟" aria-label="دلیل برگرداندن" />{err}<Btn busy={busy} disabled={!ok} onClick={() => void act('return', { note: note.trim() }, 'برای اصلاح برگشت')}>برگرداندن</Btn></>}
  </Sheet></Portal>;
}

function ReportSheet({ r, mine, done, onClose }: { r: Rep; mine: string; done: () => void; onClose: () => void }) {
  const s = useSteps<'see' | 'talk' | 'dismiss' | 'notice' | 'close'>('see', onClose), { busy, err, run, clear } = useRun(done), go = (t: 'talk' | 'dismiss' | 'notice' | 'close') => { clear(); s.go(t); };
  const act = async (action: 'dismiss' | 'notice' | 'close') => { if (await run(() => api('POST', `/op/reports/${r.id}/resolve`, { action }), 'نتیجه ثبت شد')) s.close(); };
  const T = { see: `گزارش دربارهٔ ${r.about.name}`, talk: 'گفت‌وگوی مربوط', dismiss: 'گزارش رد شود؟', notice: `تذکر به ${r.about.name} فرستاده شود؟`, close: `حساب ${r.about.name} بسته شود؟` };
  return <Portal><Sheet title={T[s.step]} onClose={s.pop}>
    {s.step === 'see' && <><div className="list"><Fact t="دلیل">{REASON[r.reason]}</Fact>{r.body && <Fact t="توضیح"><span style={{ whiteSpace: 'pre-wrap' }}>{r.body}</span></Fact>}<Fact t="گزارش‌دهنده">{r.reporter.name}</Fact>{r.reporters_count > 1 && <Fact t="تعداد">{fa(r.reporters_count)} نفر دربارهٔ این فرد گزارش داده‌اند</Fact>}<Fact t="ثبت">{deadline(r.at)}</Fact><Fact t="مهلت"><Due at={r.due_at} /></Fact></div>
      <div className="list"><button type="button" className="row" onClick={() => go('talk')}><Icon n="chat" /><span className="g"><h3>دیدن گفت‌وگو</h3><span className="fn">این دیدن ثبت می‌شود</span></span><Icon n="chev" c="chv" /></button></div>
      <div className="list"><button type="button" className="row" onClick={() => go('dismiss')}><Icon n="x" /><span className="g">رد گزارش</span><Icon n="chev" c="chv" /></button>
        {r.reason !== 'fake' && <button type="button" className="row" onClick={() => go('notice')}><Icon n="flag" /><span className="g">تذکر، خطای سبک</span><Icon n="chev" c="chv" /></button>}
        {r.about.id !== mine && <button type="button" className="row" onClick={() => go('close')} style={{ color: '#C4161C' }}><Icon n="ban" /><span className="g">بستن حساب، خطای سنگین</span><Icon n="chev" c="chv" /></button>}</div></>}
    {s.step === 'talk' && <Talk r={r} />}
    {s.step === 'dismiss' && <><p className="sub">محدودیت‌های پیش از بررسی همان لحظه برداشته می‌شود و گزارش‌دهنده «رد شد» را می‌بیند.</p>{err}<Btn busy={busy} onClick={() => void act('dismiss')}>رد گزارش</Btn></>}
    {s.step === 'notice' && <><p className="sub">{r.about.name} یک تذکر می‌گیرد، بدون نام گزارش‌دهنده. محدودیت‌های پیش از بررسی برداشته می‌شود.</p>{err}<Btn busy={busy} onClick={() => void act('notice')}>فرستادن تذکر</Btn></>}
    {s.step === 'close' && <><p className="sub">برای مزاحمت جنسی، تهدید، آسیب یا پروفایل جعلی تأییدشده. برنامه‌های پیش رویش لغو می‌شود، همراهی‌هایش بسته می‌شود و دیگر نمی‌تواند وارد شود.</p>{err}<Btn k="dg" busy={busy} onClick={() => void act('close')}>بستن حساب</Btn></>}
    {['dismiss', 'notice', 'close'].includes(s.step) && <Btn k="wh" onClick={() => window.history.back()}>انصراف</Btn>}
  </Sheet></Portal>;
}
function Talk({ r }: { r: Rep }) {
  const g = useGet<{ items: ThreadView[] }>(`/op/reports/${r.id}/thread`);
  if (g.loading) return <Loading />; if (g.error) return <p className="err">{errorText(g.error)}</p>;
  if (!g.data?.items.length) return <p className="sub">این دو نفر پیامی نفرستاده‌اند.</p>;
  return <>{g.data.items.map((t) => <div key={t.kind + t.id}><Head t={t.title} /><div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>{t.messages.map((m) => m.author ? <div className="bb" key={m.id} style={m.author.id === r.about.id ? { background: '#FFF3E8' } : undefined}><b>{m.author.name}{m.author.id === r.about.id ? '، گزارش‌شده' : ''}</b>{m.body}<span className="fn" style={{ display: 'block' }}>{deadline(m.at)}</span></div> : <p className="fn sy" key={m.id}>{m.body}</p>)}</div></div>)}</>;
}

/** کد فقط همین یک بار دیده می‌شود */
function CodeShown({ code }: { code: string }) {
  const box = useRef<HTMLDivElement>(null);
  /* بدون https مرورگر clipboard نمی‌دهد؛ راه قدیمی با انتخاب متن */
  const no = () => { const g = window.getSelection(); g?.removeAllRanges(); if (box.current) { const x = document.createRange(); x.selectNodeContents(box.current); g?.addRange(x); } toast(document.execCommand('copy') ? 'کد کپی شد' : 'کپی نشد. کد را دستی بردارید'); };
  return <><p className="sub">این کد فقط همین یک بار نشان داده می‌شود. آن را برای همان فرد بفرستید.</p><div ref={box} className="bl" dir="ltr" style={{ fontFamily: 'ui-monospace, Consolas, Menlo, monospace', textAlign: 'center', fontSize: 30, lineHeight: '44px', fontWeight: 700, userSelect: 'all' }}>{code}</div>
    <Btn onClick={() => { if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => toast('کد کپی شد'), no); else no(); }}>کپی کردن کد</Btn></>;
}
function CodeSheet({ done, onClose }: { done: () => void; onClose: () => void }) {
  const { busy, err, run } = useRun(done), [to, setTo] = useState(''), [code, setCode] = useState('');
  return <Portal><Sheet title={code ? 'کد دعوت آماده است' : 'کد دعوت تازه'} onClose={onClose}>{code ? <><CodeShown code={code} /><Btn k="wh" onClick={closeSheet}>تمام</Btn></>
    : <><p className="sub">هر کد برای یک نفر است. نام فقط برای اپراتور دیده می‌شود.</p><input className="fd" maxLength={60} value={to} onChange={(e) => setTo(e.target.value)} placeholder="این کد برای کیست؟" aria-label="نام گیرندهٔ کد" />{err}<Btn busy={busy} disabled={!to.trim()} onClick={() => void run(async () => setCode((await api<{ code: string }>('POST', '/op/codes', { issued_to: to.trim() })).code))}>ساختن کد</Btn></>}</Sheet></Portal>;
}
function VoidSheet({ c, done, onClose }: { c: Code; done: () => void; onClose: () => void }) {
  const { busy, err, run } = useRun(done);
  return <Portal><Sheet title="این کد باطل شود؟" onClose={onClose}><p className="sub">{c.user ? `${c.user.name} از همهٔ گوشی‌ها بیرون می‌رود و با این کد دیگر وارد نمی‌شود.` : 'کسی با این کد دیگر نمی‌تواند حساب بسازد.'} کد باطل‌شده برنمی‌گردد.</p>{err}<Btn k="dg" busy={busy} onClick={() => void run(() => api('POST', `/op/codes/${c.id}/void`), 'کد باطل شد').then((ok) => ok && closeSheet())}>باطل کردن کد</Btn><Btn k="wh" onClick={closeSheet}>انصراف</Btn></Sheet></Portal>;
}

function UserSheet({ u, mine, done, onClose }: { u: User; mine: string; done: () => void; onClose: () => void }) {
  const s = useSteps<'see' | 'gender' | 'code' | 'close' | 'erase'>('see', onClose), { busy, err, run, clear } = useRun(done), [hit, setHit] = useState<string[]>([]), [sure, setSure] = useState(false), [code, setCode] = useState('');
  const to: Gender = u.gender === 'f' ? 'm' : 'f', toT = to === 'f' ? 'خانم' : 'آقا', url = `/op/users/${u.id}`;
  const go = (t: 'code' | 'close' | 'erase') => { clear(); s.go(t); }, end = async (f: () => Promise<unknown>, t: string) => { if (await run(f, t)) s.close(); };
  const T = { see: u.name, gender: `${u.name} «${toT}» ثبت شود؟`, code: 'کد جایگزین', close: `حساب ${u.name} بسته شود؟`, erase: `اطلاعات ${u.name} پاک شود؟` };
  return <Portal><Sheet title={T[s.step]} onClose={s.pop}>
    {s.step === 'see' && <><div className="list">
      <button type="button" className="row" disabled={busy} onClick={() => void run(async () => { const r = await api<{ affected: { title: string }[] }>('PATCH', `${url}/gender`, { gender: to, dry: true }); setHit(r.affected.map((x) => `«${x.title}»`)); s.go('gender'); })}><Icon n="usf" /><span className="g">عوض کردن به «{toT}»</span><Icon n="chev" c="chv" /></button>
      {!u.closed && u.id !== mine && <button type="button" className="row" onClick={() => go('code')}><Icon n="lock" /><span className="g"><h3>کد جایگزین</h3><span className="fn">وقتی کدش را گم کرده است</span></span><Icon n="chev" c="chv" /></button>}</div>
      {u.id !== mine && <div className="list">{!u.closed && <button type="button" className="row" style={{ color: '#C4161C' }} onClick={() => go('close')}><Icon n="ban" /><span className="g">بستن حساب</span><Icon n="chev" c="chv" /></button>}<button type="button" className="row" style={{ color: '#C4161C' }} onClick={() => go('erase')}><Icon n="x" /><span className="g">پاک کردن اطلاعات</span><Icon n="chev" c="chv" /></button></div>}{err}</>}
    {s.step === 'gender' && <><p className="sub">خود کاربر نمی‌تواند این را عوض کند.</p>{hit.length > 0 && <Msg icon="x">این برنامه‌های ویژهٔ خانم‌ها برایش لغو یا بسته می‌شود: {joint(hit)}</Msg>}{err}<Btn busy={busy} onClick={() => void end(() => api('PATCH', `${url}/gender`, { gender: to }), 'عوض شد')}>ثبت «{toT}»</Btn></>}
    {s.step === 'code' && (code ? <><CodeShown code={code} /><Btn k="wh" onClick={s.close}>تمام</Btn></> : <><p className="sub">کد قبلی {u.name} باطل می‌شود و از همهٔ گوشی‌ها بیرون می‌رود. با کد تازه به همین حساب وارد می‌شود.</p>{err}<Btn busy={busy} onClick={() => void run(async () => setCode((await api<{ code: string }>('POST', '/op/codes', { issued_to: u.name, user_id: u.id })).code))}>ساختن کد جایگزین</Btn></>)}
    {s.step === 'close' && <><p className="sub">برنامه‌های پیش رویش لغو می‌شود، همراهی‌ها و درخواست‌هایش بسته می‌شود و دیگر نمی‌تواند وارد شود. نام و سابقه‌اش می‌ماند.</p>{err}<Btn k="dg" busy={busy} onClick={() => void end(() => api('POST', `${url}/close`), 'حساب بسته شد')}>بستن حساب</Btn></>}
    {s.step === 'erase' && <><p className="sub">حساب بسته می‌شود و نام، عکس‌ها، شغل، محله، سطح و جواب‌هایش پاک می‌شود. ردیف حساب با نام «کاربر حذف‌شده» می‌ماند تا برنامه و امتیاز دیگران خراب نشود.</p>
      <div className="list"><button type="button" role="checkbox" aria-checked={sure} className={'row' + (sure ? ' on' : '')} onClick={() => setSure(!sure)}><span className="g">می‌دانم این کار برنمی‌گردد</span><span className="ck"><Icon n="ok" /></span></button></div>{err}<Btn k="dg" busy={busy} disabled={!sure} onClick={() => void end(() => api('POST', `${url}/erase`), 'اطلاعات پاک شد')}>پاک کردن اطلاعات</Btn></>}
    {(s.step === 'gender' || s.step === 'close' || s.step === 'erase') && <Btn k="wh" onClick={() => window.history.back()}>انصراف</Btn>}
  </Sheet></Portal>;
}
