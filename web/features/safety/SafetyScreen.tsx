'use client';
import { useState } from 'react';
import { api, changed, useGet, useMe } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Empty, Head, Icon, LinkBtn, Loading, Screen, Sheet, Top, closeSheet, toast } from '@/ui/index.tsx';
import { dayOf } from '@shared/rules.ts';
import { pdate } from '@shared/format.ts';
import type { PersonMini, ReportView } from '@shared/contract.ts';
import { HelpButton } from './HelpButton.tsx';
import { PersonMenu, REASON } from './PersonMenu.tsx';
import { Portal } from './overlay.tsx';

const STATUS: Record<ReportView['status'], [string, string]> = { open: ['در حال بررسی', '#8A5200'], handled: ['رسیدگی شد', 'var(--n)'], dismissed: ['رد شد', 'var(--l2)'] };

export function SafetyScreen() {
  const { me, ready } = useMe(), blocks = useGet<{ items: PersonMini[] }>(me ? '/me/blocks' : null), reports = useGet<{ items: ReportView[] }>(me ? '/me/reports' : null);
  const [free, setFree] = useState<PersonMini | null>(null), [rep, setRep] = useState<PersonMini | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  async function unblock() {
    if (!free) return; setBusy(true); setErr('');
    try { await api('DELETE', `/blocks/${free.id}`); toast(`مسدودی ${free.name} برداشته شد`); closeSheet(); changed(); } catch (e) { setErr(errorText(e)); }
    setBusy(false);
  }
  const bad = blocks.error ?? reports.error;
  return <><Screen><Top title="ایمنی" />
    <div className="list" style={{ marginTop: 8 }}><HelpButton row /></div>
    {!ready || (me && (blocks.loading || reports.loading)) ? <Loading />
      : !me ? <Empty title="وارد نشده‌اید" text="مسدودشده‌ها و گزارش‌هایتان بعد از ورود دیده می‌شود."><LinkBtn href="/login/?next=/safety/">ورود</LinkBtn></Empty>
      : bad ? <Empty title="گرفته نشد" text={errorText(bad)}><Btn k="sec" onClick={() => { void blocks.reload(); void reports.reload(); }}>دوباره</Btn></Empty>
      : <>
        <Head t="مسدودشده‌ها" />
        {blocks.data?.items.length ? <div className="list">{blocks.data.items.map((p) => <div className="row" key={p.id}><Avatar p={p} /><h3 className="g">{p.name}</h3>
          <button type="button" className="rd" onClick={() => setRep(p)} aria-label={`گزارش دربارهٔ ${p.name}`}><Icon n="flag" /></button>
          <button type="button" className="lk" onClick={() => { setErr(''); setFree(p); }}>رفع مسدودی</button></div>)}</div>
          : <div className="bl" style={{ marginTop: 0 }}><p className="sub">کسی را مسدود نکرده‌اید. از پروفایل هر نفر می‌توانید او را مسدود کنید.</p></div>}
        <Head t="گزارش‌های من" />
        {reports.data?.items.length ? <div className="list">{reports.data.items.map((r) => <div className="row" key={r.id}><span className="g"><h3>{r.about}</h3><span className="fn">{REASON[r.reason]}، {pdate(dayOf(r.at))}</span></span><span className="v" style={{ color: STATUS[r.status][1], fontSize: 14 }}>{STATUS[r.status][0]}</span></div>)}</div>
          : <div className="bl" style={{ marginTop: 0 }}><p className="sub">گزارشی نداده‌اید.</p></div>}
      </>}
  </Screen>
    {free && <Portal><Sheet title={`مسدودی ${free.name} برداشته شود؟`} onClose={() => setFree(null)}><p className="sub">دوباره پروفایل و برنامه‌های همدیگر را می‌بینید. همراهی‌هایی که لغو شده است خودبه‌خود برنمی‌گردد.</p>{err && <p className="err" role="alert">{err}</p>}<Btn busy={busy} onClick={() => void unblock()}>رفع مسدودی</Btn><Btn k="wh" onClick={closeSheet}>انصراف</Btn></Sheet></Portal>}
    {rep && <PersonMenu userId={rep.id} name={rep.name} start="report" isBlocked onClose={() => setRep(null)} />}
  </>;
}
