'use client';
import { useState } from 'react';
import { api, useMe } from '@/lib/api.ts';
import type { ApiFail } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Icon, Msg, Sheet, closeSheet, toast } from '@/ui/index.tsx';
import { deadline, joint } from '@shared/format.ts';
import type { PersonMini, PlanView } from '@shared/contract.ts';
import { Portal } from '@/features/safety/overlay.tsx';

/** ثبت نیامدن (از ساعت حرکت تا ۲۴ ساعت بعد از پایان) و جواب کسی که برایش ثبت شده است */
export function NoShowBox({ plan, onChange }: { plan: PlanView; onChange: () => void }) {
  const { me } = useMe(), v = plan.private;
  const [open, setOpen] = useState(false), [ids, setIds] = useState<string[]>([]), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  if (!v || !me) return null;
  const people: PersonMini[] = [v.host, ...v.companions].filter((p, i, l) => p.id !== me.id && l.findIndex((x) => x.id === p.id) === i), mine = v.my_no_show;
  const hostGone = ids.includes(plan.host.id), filed = v.filed_no_shows ?? [], left = people.filter((p) => !filed.some((x) => x.user_id === p.id));
  const names = (st: string) => { const l = people.filter((p) => filed.some((x) => x.user_id === p.id && x.status === st)).map((p) => p.name); return l.length ? joint(l) : ''; }, many = (st: string) => filed.filter((x) => x.status === st).length > 1;
  async function run(f: () => Promise<unknown>, done: string) {
    setBusy(true); setErr('');
    try { await f(); toast(done); closeSheet(); onChange(); } catch (e) { setErr((e as ApiFail).code === 'closed' ? 'مهلت جواب تمام شده است.' : (e as ApiFail).code === 'not_now' ? 'نیامدن از ساعت حرکت تا ۲۴ ساعت بعد از پایان برنامه ثبت می‌شود.' : errorText(e)); }
    setBusy(false);
  }
  const answer = (came: boolean) => run(() => api('POST', `/no-shows/${mine!.id}/answer`, { came }), came ? 'جوابتان ثبت شد. در سابقهٔ شما نمی‌آید' : 'ثبت شد');
  return <>
    {mine?.status === 'open' && <div className="bl"><h3>سر قرار این برنامه بودید؟</h3>
      <p className="sub">برای شما «نیامدن» ثبت شده است. تا {deadline(mine.answer_by)} جواب بدهید. اگر جواب ندهید، در سابقه‌تان می‌آید.</p>
      {err && !open && !ask && <p className="err" role="alert">{err}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 14 }}><Btn busy={busy} onClick={() => void answer(true)}>بله، بودم</Btn><Btn k="sec" disabled={busy} onClick={() => { setErr(''); setAsk(true); }}>نه، نبودم</Btn></div></div>}
    {mine?.status === 'confirmed' && <Msg icon="clock">نیامدن شما در این برنامه ثبت شده است. برای این برنامه امتیاز نمی‌دهید و نمی‌گیرید.</Msg>}
    {names('denied') && <Msg icon="clock">{names('denied')} {many('denied') ? 'گفته‌اند' : 'گفته است'} که سر قرار {many('denied') ? 'بوده‌اند' : 'بوده است'}. نیامدن در سابقه نمی‌آید.</Msg>}
    {names('confirmed') && <Msg icon="clock">نیامدن {names('confirmed')} در این برنامه تأیید شد.</Msg>}
    {names('open') && <Msg icon="clock">نیامدن {names('open')} ثبت شد. تا ۲۴ ساعت فرصت جواب هست و تا آن وقت امتیاز شما به هم بسته می‌ماند.</Msg>}
    {v.can_no_show && mine?.status !== 'confirmed' && left.length > 0 && <div className="list" style={{ marginTop: 12 }}><button type="button" className="row" onClick={() => { setErr(''); setIds(left.length === 1 ? [left[0].id] : []); setOpen(true); }}><Icon n="usf" /><span className="g"><h3>کسی سر قرار نیامد؟</h3><span className="fn">تا ۲۴ ساعت بعد از پایان برنامه ثبت می‌شود</span></span><Icon n="chev" c="chv" /></button></div>}
    {open && <Portal><Sheet title="چه کسی نیامده است؟" onClose={() => setOpen(false)}>
      <p className="sub">اول از خودش می‌پرسیم. اگر قبول کند یا تا ۲۴ ساعت جواب ندهد، در سابقه‌اش می‌آید.</p>
      <div className="list">{left.map((p) => { const on = ids.includes(p.id); return <button type="button" key={p.id} role="checkbox" aria-checked={on} className={'row' + (on ? ' on' : '')} onClick={() => setIds(on ? ids.filter((x) => x !== p.id) : [...ids, p.id])}><Avatar p={p} /><span className="g"><h3>{p.name}</h3>{p.id === plan.host.id && <span className="fn">برگزارکننده</span>}</span><span className="ck"><Icon n="ok" /></span></button>; })}</div>
      {(hostGone || (ids.length > 0 && ids.length === people.length)) && <Msg ok icon="ok">برای شما غیبت حساب نمی‌شود.</Msg>}
      {err && <p className="err" role="alert">{err}</p>}
      <Btn busy={busy} disabled={!ids.length} onClick={() => void run(async () => { await api('POST', `/plans/${plan.id}/no-shows`, { user_ids: ids }); }, 'نیامدن ثبت شد')}>ثبت نیامدن</Btn>
      <Btn k="wh" onClick={closeSheet}>انصراف</Btn></Sheet></Portal>}
    {ask && <Portal><Sheet title="ثبت شود که نبودید؟" onClose={() => setAsk(false)}><p className="sub">نیامدن در عدد حضور پروفایلتان می‌آید و برای این برنامه امتیاز نمی‌دهید و نمی‌گیرید. این جواب عوض نمی‌شود.</p>{err && <p className="err" role="alert">{err}</p>}<Btn busy={busy} onClick={() => void answer(false)}>ثبت جواب</Btn><Btn k="wh" onClick={closeSheet}>انصراف</Btn></Sheet></Portal>}
  </>;
}
