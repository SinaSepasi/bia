'use client';
import { useRef, useState } from 'react';
import { api, changed, useGet } from '@/lib/api.ts';
import type { ApiFail } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Btn, Icon, Msg, Sheet, Toggle, toast } from '@/ui/index.tsx';
import { joint } from '@shared/format.ts';
import type { BlockPreview, ReportReason, UserView } from '@shared/contract.ts';
import { Portal, useSteps } from './overlay.tsx';

export const REASON: Record<ReportReason, string> = { harassment: 'مزاحمت یا رفتار ناشایست', dangerous: 'رفتار خطرناک در مسیر', fake: 'پروفایل جعلی', no_show: 'نیامدن سر قرار', other: 'موضوع دیگر' };
const urgent = (r: ReportReason | null) => r === 'harassment' || r === 'dangerous';
const titles = (l: { title: string }[]) => joint(l.map((x) => `«${x.title}»`));

/** پیامد مسدود کردن، با انتخاب انصراف از برنامه‌های مشترک شخص دیگر */
function Consequences({ data, name, leave, setLeave }: { data: BlockPreview; name: string; leave: string[]; setLeave: (l: string[]) => void }) {
  return <>
    {data.cancelled.length > 0 && <Msg icon="x">همراهی شما و {name} در {titles(data.cancelled)} لغو می‌شود.</Msg>}
    {data.shared.length > 0 && <><Msg icon="group">هر دو همراه {titles(data.shared)} هستید و گفت‌وگوی گروه برای هر دو باز می‌ماند. اگر بخواهید، همین‌جا انصراف بدهید.</Msg>
      <div className="list">{data.shared.map((p) => { const on = leave.includes(p.id); return <button type="button" key={p.id} role="checkbox" aria-checked={on} className={'row' + (on ? ' on' : '')} onClick={() => setLeave(on ? leave.filter((x) => x !== p.id) : [...leave, p.id])}><span className="g">انصراف از «{p.title}»</span><span className="ck"><Icon n="ok" /></span></button>; })}</div></>}
  </>;
}

/** برگهٔ مسدود کردن و گزارش. start='report' مستقیم فرم گزارش را باز می‌کند؛ isBlocked یعنی از قبل مسدود است و کلید مسدود کردن لازم نیست. */
export function PersonMenu({ userId, name, planId, onClose, start = 'menu', isBlocked = false, onBlocked }: { userId: string; name: string; planId?: string; onClose: () => void; start?: 'menu' | 'report'; isBlocked?: boolean; /** جای تازه کردن صفحه، وقتی بعد از مسدود کردن باید از آن رفت */ onBlocked?: () => void }) {
  /* تازه شدن صفحهٔ زیر بعد از بسته شدن برگه؛ وگرنه پروفایل مسدودشده همان لحظه می‌رود و برگه را با خودش می‌برد */
  const dirty = useRef(false), gone = useRef(false), s = useSteps<'menu' | 'block' | 'report' | 'sent'>(start, () => { onClose(); if (gone.current && onBlocked) onBlocked(); else if (dirty.current) changed(); });
  const user = useGet<UserView>(isBlocked ? null : `/users/${userId}`), preview = useGet<BlockPreview>(isBlocked ? null : `/blocks/preview/${userId}`);
  const [leave, setLeave] = useState<string[]>([]), [reason, setReason] = useState<ReportReason | null>(null), [text, setText] = useState(''), [withBlock, setWithBlock] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const companion = user.data?.companion === 'yes';
  const go = (t: 'block' | 'report') => { setErr(''); s.go(t); };
  async function block() {
    setBusy(true); setErr('');
    try { await api('POST', '/blocks', { user_id: userId, leave_plan_ids: leave }); toast(`${name} مسدود شد`); dirty.current = gone.current = true; s.close(); }
    catch (e) { setErr(errorText(e)); setBusy(false); }
  }
  async function report() {
    if (!reason) return; const b = withBlock && !isBlocked; setBusy(true); setErr('');
    try {
      /* انصراف از برنامهٔ مشترک فقط در نشانی مسدود کردن هست */
      await api('POST', '/reports', { user_id: userId, plan_id: planId ?? null, reason, body: text.trim(), block: b && !leave.length });
      if (b && leave.length) await api('POST', '/blocks', { user_id: userId, leave_plan_ids: leave });
      dirty.current = true; gone.current = b; s.finish('sent');
    } catch (e) { setErr((e as ApiFail).code === 'not_found' ? 'فقط دربارهٔ کسی می‌توانید گزارش بدهید که با او برنامه یا گفت‌وگو داشته‌اید.' : errorText(e)); }
    setBusy(false);
  }
  const title = { menu: name, block: `${name} مسدود شود؟`, report: `گزارش دربارهٔ ${name}`, sent: 'گزارش ثبت شد' }[s.step];
  return <Portal><Sheet title={title} onClose={s.pop}>
    {s.step === 'menu' && <div className="list">
      <button type="button" className="row" onClick={() => go('block')}><Icon n="ban" /><span className="g"><h3>مسدود کردن</h3><span className="fn">پروفایل و برنامه‌های همدیگر را نمی‌بینید</span></span><Icon n="chev" c="chv" /></button>
      {user.data && !user.data.can_report
        ? <div className="row"><Icon n="flag" /><span className="g"><h3>گزارش دادن</h3><span className="fn">بعد از برنامه یا گفت‌وگو با این فرد ممکن است</span></span></div>
        : <button type="button" className="row" onClick={() => go('report')}><Icon n="flag" /><span className="g"><h3>گزارش دادن</h3><span className="fn">یک نفر از تیم گزارش را بررسی می‌کند</span></span><Icon n="chev" c="chv" /></button>}
    </div>}

    {s.step === 'block' && <>
      <p className="sub">پروفایل و برنامه‌های همدیگر را نمی‌بینید و نمی‌توانید به هم درخواست، دعوت یا پیام بدهید. درخواست‌های منتظر بین شما هم بسته می‌شود. به {name} گفته نمی‌شود که مسدودش کرده‌اید.</p>
      {companion && <Msg icon="x">از «همراه‌های من» هم برداشته می‌شود و با رفع مسدودی برنمی‌گردد.</Msg>}
      {preview.loading && <div className="sk" aria-busy="true" />}
      {preview.data && <Consequences data={preview.data} name={name} leave={leave} setLeave={setLeave} />}
      {preview.error && <p className="err">{errorText(preview.error)} <button type="button" className="lk" onClick={() => void preview.reload()}>دوباره</button></p>}
      {err && <p className="err" role="alert">{err}</p>}
      <Btn k="dg" busy={busy} disabled={!preview.data} onClick={() => void block()}>مسدود کردن</Btn>
      <Btn k="wh" onClick={() => window.history.back()}>انصراف</Btn>
    </>}

    {s.step === 'report' && <>
      <p className="sub">نام شما به {name} گفته نمی‌شود.</p>
      <div className="list" role="radiogroup" aria-label="دلیل گزارش">{(Object.keys(REASON) as ReportReason[]).map((r) => <button type="button" key={r} role="radio" aria-checked={reason === r} className={'row' + (reason === r ? ' on' : '')} style={{ minHeight: 52 }} onClick={() => { setReason(r); setWithBlock(urgent(r) || r === 'fake'); }}><span className="g">{REASON[r]}</span><span className="ck"><Icon n="ok" /></span></button>)}</div>
      {urgent(reason) && <Msg icon="sos">اگر همین حالا در خطرید، اول با پلیس تماس بگیرید. <a className="lk" href="tel:110" style={{ minHeight: 0, padding: '4px 0' }}>تماس با ۱۱۰</a></Msg>}
      {reason && <><textarea className="fd" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} aria-label="توضیح" placeholder={reason === 'other' ? 'بنویسید چه شده است' : 'توضیح بیشتر (اختیاری)'} />
        {!isBlocked && <div className="list"><div className="row"><span className="g"><h3>مسدود کردن {name}</h3><span className="fn">همدیگر را در «بیا» نمی‌بینید</span></span><Toggle on={withBlock} onChange={setWithBlock} label={`مسدود کردن ${name}`} /></div></div>}
        {withBlock && preview.data && <Consequences data={preview.data} name={name} leave={leave} setLeave={setLeave} />}</>}
      {err && <p className="err" role="alert">{err}</p>}
      <Btn busy={busy} disabled={!reason || (reason === 'other' && !text.trim())} onClick={() => void report()}>{!reason ? 'دلیل را انتخاب کنید' : reason === 'other' && !text.trim() ? 'توضیح را بنویسید' : 'فرستادن گزارش'}</Btn>
    </>}

    {s.step === 'sent' && <>
      <p className="sub">یک نفر از تیم تا {urgent(reason) ? '۲۴' : '۷۲'} ساعت آن را بررسی می‌کند. نتیجه را در پروفایل خودتان، بخش ایمنی می‌بینید.{withBlock && !isBlocked ? ` ${name} هم مسدود شد.` : ''}</p>
      {urgent(reason) && <Msg icon="sos">برای کمک فوری با پلیس تماس بگیرید. <a className="lk" href="tel:110" style={{ minHeight: 0, padding: '4px 0' }}>تماس با ۱۱۰</a></Msg>}
      <Btn k="wh" onClick={s.close}>بستن</Btn>
    </>}
  </Sheet></Portal>;
}
