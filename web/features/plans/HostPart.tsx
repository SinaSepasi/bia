'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CancelReason, PlanView, RequestForHost } from '@shared/contract.ts';
import { ACTIVITY, LEVEL } from '@shared/rules.ts';
import { deadline, fa } from '@shared/format.ts';
import { api, fileSrc } from '@/lib/api.ts';
import { Avatar, Btn, Chip, Head, Icon, Msg, closeSheet, ratingText } from '@/ui/index.tsx';
import { Sheet, bg, shrink, type useAct } from './bits.tsx';
type Act = ReturnType<typeof useAct>;

export function HostRequests({ p, act }: { p: PlanView; act: Act }) {
  const [no, setNo] = useState<RequestForHost | null>(null), h = p.hosting!;
  return <>
    {p.state === 'waiting_review' && <Msg icon="clock">تیم «بیا» این رویداد را پیش از انتشار و تا ۲۴ ساعت می‌بیند. تا آن موقع روی نقشه نیست.</Msg>}
    {p.state === 'returned' && <Msg icon="flag">رویداد برای اصلاح برگشته است{h.review_note ? `: ${h.review_note}` : '.'}</Msg>}
    {h.wanted_capacity && p.state !== 'waiting_review' && p.state !== 'returned' && <Msg icon="clock">ظرفیت {fa(h.wanted_capacity)} نفر منتظر تأیید تیم «بیا» است. تا آن موقع ظرفیت {fa(p.capacity)} نفر می‌ماند.</Msg>}
    {p.not_taking && !['ended', 'cancelled'].includes(p.state) && <Msg>این برنامه فعلاً درخواست تازه نمی‌گیرد. برنامه و همراه‌های فعلی سر جایشان هستند.</Msg>}
    {h.requests.length > 0 && <Head t="درخواست‌ها" note={`${fa(h.requests.length)} نفر منتظر جواب`} />}
    {h.requests.map((r) => { const u = r.user, lv = u.levels[p.activity], c = u.common;
      return <div className="list" key={r.id} style={{ marginBottom: 12 }}>
        <Link className="row" href={`/user/?id=${u.id}`}><Avatar p={u} /><span className="g"><h3>{u.name}</h3><span className="fn">{ratingText(u.rating)}، {u.attended_of ? `${fa(u.attended)} حضور از ${fa(u.attended_of)} برنامه` : 'هنوز برنامه‌ای نرفته'}</span></span><Icon n="chev" c="chv" /></Link>
        <div style={{ padding: '10px 16px 14px' }}>
          <p className="sub" style={lv && lv < p.level ? { color: 'var(--at)' } : undefined}>سطح در {ACTIVITY[p.activity]}: {lv ? LEVEL[lv] : 'نامعلوم'}{lv && lv < p.level ? `، کمتر از سطح برنامه (${LEVEL[p.level]})` : ''}</p>
          {c.length > 0 && <p className="sub">{c.slice(0, 2).join('، ')}</p>}
          {r.first_message && <p style={{ background: 'var(--bg)', borderRadius: '16px 4px 16px 16px', padding: '10px 14px', margin: '10px 0 0', fontSize: 15, overflowWrap: 'anywhere' }}>{r.first_message}</p>}
          <p className="fn" style={{ margin: '10px 0' }}>تا {deadline(r.expires_at)} فرصت جواب دارید.</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 1fr', gap: 8 }}>
            <Btn style={{ height: 44 }} busy={act.busy === r.id} onClick={() => act.run(r.id, () => api('POST', `/requests/${r.id}/accept`, {}), `${u.name} به برنامه اضافه شد`, { overlap: `${u.name} حالا در همین ساعت برنامهٔ دیگری دارد.` })}>قبول</Btn>
            <Btn k="sec" style={{ height: 44, color: 'var(--l)' }} onClick={() => setNo(r)}>رد</Btn>
            <Link className="btn sec" style={{ height: 44 }} href={`/chat/?k=request&id=${r.id}`}>گفت‌وگو{r.unread > 0 && ` (${fa(r.unread)})`}</Link>
          </div>
        </div></div>; })}
    {no && <Sheet title={`درخواست ${no.user.name} رد شود؟`} onClose={() => setNo(null)}><p className="sub">{no.user.name} فقط می‌بیند که پذیرفته نشده و دیگر نمی‌تواند برای این برنامه درخواست بدهد.</p><Btn k="dg" busy={act.busy === 'no'} onClick={async () => { if (await act.run('no', () => api('POST', `/requests/${no.id}/reject`, {}), 'درخواست رد شد')) closeSheet(); }}>رد درخواست</Btn><Btn k="wh" onClick={closeSheet}>فعلاً نه</Btn></Sheet>}
  </>;
}

export function RemoveSheet({ p, who, act, onClose }: { p: PlanView; who: { id: string; name: string }; act: Act; onClose: () => void }) {
  return <Sheet title={`${who.name} کنار گذاشته شود؟`} onClose={onClose}><p className="sub">جای او باز می‌شود، به او خبر داده می‌شود و دیگر ساعت، محل قرار و گفت‌وگوی گروه را نمی‌بیند. برای این برنامه دوباره نمی‌تواند درخواست بدهد.</p><Btn k="dg" busy={act.busy === 'rm'} onClick={async () => { if (await act.run('rm', () => api('DELETE', `/plans/${p.id}/members/${who.id}`), `${who.name} کنار گذاشته شد`)) closeSheet(); }}>کنار گذاشتن</Btn><Btn k="wh" onClick={closeSheet}>می‌ماند</Btn></Sheet>;
}

const WHY: [CancelReason, string][] = [['weather', 'هوا بد است'], ['cannot_come', 'نمی‌توانم بیایم'], ['too_few', 'نفر کم است']];
export function HostTools({ p, act }: { p: PlanView; act: Act }) {
  const [open, setOpen] = useState<null | 'cancel' | 'end'>(null), [why, setWhy] = useState<CancelReason | null>(null), router = useRouter();
  if (p.state === 'ended' || p.state === 'cancelled') return null;
  const started = p.state === 'running', wait = p.hosting!.requests.length;
  return <>
    {!started && <RoutePhotos p={p} act={act} />}
    <Head t="مدیریت برنامه" />
    <div className="list">
      {!started && <button type="button" className="row" onClick={() => router.push(`/new/?edit=${p.id}`)}><Icon n="flag" /><span className="g">ویرایش<span className="fn" style={{ display: 'block' }}>به همراه‌ها خبر داده می‌شود</span></span><Icon n="chev" c="chv" /></button>}
      {!started && <button type="button" className="row" onClick={() => setOpen('cancel')}><Icon n="ban" /><span className="g">لغو برنامه</span><Icon n="chev" c="chv" /></button>}
      <button type="button" className="row" disabled={!p.hosting!.can_end} onClick={() => setOpen('end')} style={p.hosting!.can_end ? undefined : { color: 'var(--l2)', cursor: 'default' }}><Icon n="ok" /><span className="g">تمام شد<span className="fn" style={{ display: 'block' }}>{p.hosting!.can_end ? 'وقتی همه برگشتند بزنید تا امتیاز باز شود' : 'بعد از ساعت حرکت فعال می‌شود'}</span></span></button>
    </div>
    {open === 'cancel' && <Sheet title="لغو برنامه" onClose={() => setOpen(null)}><p className="sub">{p.companions_count ? `به ${fa(p.companions_count)} همراه همین حالا خبر داده می‌شود.` : 'هنوز همراهی ندارید و برنامه از روی نقشه برداشته می‌شود.'}{wait ? ` ${fa(wait)} درخواست منتظر هم بسته می‌شود.` : ''}</p><p className="q">چرا لغو می‌کنید؟</p><div className="wr">{WHY.map(([k, t]) => <Chip key={k} style={{ height: 44, borderRadius: 22 }} on={why === k} onClick={() => setWhy(k)}>{t}</Chip>)}</div>{!why && <p className="fn" style={{ margin: '12px 4px 0' }}>برای لغو، یک دلیل را انتخاب کنید.</p>}<Btn k="dg" disabled={!why} busy={act.busy === 'c'} onClick={async () => { if (await act.run('c', () => api('POST', `/plans/${p.id}/cancel`, { reason: why }), 'برنامه لغو شد')) closeSheet(); }}>لغو برنامه</Btn><Btn k="wh" onClick={closeSheet}>برنامه می‌ماند</Btn></Sheet>}
    {open === 'end' && <Sheet title="برنامه تمام شد؟" onClose={() => setOpen(null)}><p className="sub">با تمام شدن برنامه، امتیاز دادن برای کسانی که آمده‌اند باز می‌شود. این کار برنمی‌گردد.</p><Btn busy={act.busy === 'e'} onClick={async () => { if (await act.run('e', () => api('POST', `/plans/${p.id}/end`, {}), 'برنامه تمام شد')) closeSheet(); }}>تمام شد</Btn><Btn k="wh" onClick={closeSheet}>هنوز نه</Btn></Sheet>}
  </>;
}

/** شناسهٔ عکس از روی نشانی امضاشده */
const mediaId = (u: string) => u.split('?')[0].split('/').at(-1)!;
function RoutePhotos({ p, act }: { p: PlanView; act: Act }) {
  const box = useRef<HTMLInputElement>(null), urls = p.route_photos;
  const add = (files: FileList | null) => { const l = [...(files ?? [])].slice(0, 3 - urls.length); if (l.length) void act.run('ph', async () => { for (const f of l) await api('POST', `/plans/${p.id}/route-photos`, await shrink(f)); }, 'عکس اضافه شد').then(() => { if (box.current) box.current.value = ''; }); };
  return <><Head t="عکس‌های مسیر" note="تا ۳ عکس" /><div className="ph">{urls.map((u, i) => <i key={mediaId(u)} style={bg(fileSrc(u))}><button type="button" disabled={!!act.busy} aria-label={`حذف عکس ${fa(i + 1)}`} onClick={() => act.run('ph', () => api('DELETE', `/plans/${p.id}/route-photos/${mediaId(u)}`), 'عکس حذف شد')}><Icon n="x" /></button></i>)}{urls.length < 3 && <label className="add"><Icon n="plus" /><span>{act.busy === 'ph' ? 'در حال فرستادن' : 'انتخاب عکس'}</span><input ref={box} type="file" accept="image/*" multiple disabled={!!act.busy} onChange={(e) => add(e.target.files)} aria-label="انتخاب عکس مسیر" /></label>}</div></>;
}
