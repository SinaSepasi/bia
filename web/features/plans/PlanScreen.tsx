'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { PlanCard, PlanView } from '@shared/contract.ts';
import { ACTIVITY, LEVEL, PART, levelText } from '@shared/rules.ts';
import { dayText, deadline, dec, fa, hm, num, pdate, toman } from '@shared/format.ts';
import { api, fileSrc, useGet, useMe } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, BackBtn, Btn, Empty, Head, Icon, LinkBtn, Loading, Msg, Screen, Top, closeSheet, ratingText } from '@/ui/index.tsx';
import { RouteThumb } from '@/features/map/RouteThumb.tsx';
import { HelpButton } from '@/features/safety/HelpButton.tsx';
import { NoShowBox } from '@/features/noshow/NoShowBox.tsx';
import { PlanMedia } from '@/features/stories/PlanMedia.tsx';
import { Fade, Photos, PlanRow, Sheet, bg, placeName, placePhoto, sharePlan, useAct, useLoginHref } from './bits.tsx';
import { HostRequests, HostTools, RemoveSheet } from './HostPart.tsx';
import { InviteSheet } from './InviteSheet.tsx';

type Open = null | 'request' | 'leave' | 'invite' | { remove: { id: string; name: string } };
const OVER: Record<string, string> = {
  rejected: 'درخواست شما پذیرفته نشد. این ساعت برایتان آزاد است.', removed: 'همراهی شما در این برنامه لغو شد.', expired: 'درخواست شما بی‌جواب ماند و باطل شد. این ساعت برایتان آزاد است.',
  full: 'ظرفیت پر شد و درخواست شما بسته شد. این ساعت برایتان آزاد است.', time_conflict: 'ساعت این برنامه عوض شد و با برنامهٔ دیگر شما یکی شد؛ برای همین درخواست یا همراهی شما بسته شد.', closed: 'همراهی شما در این برنامه لغو شد.',
};

const CANCELLED = { weather: 'دلیل: هوا بد است.', cannot_come: 'دلیل: برگزارکننده نمی‌تواند بیاید.', too_few: 'دلیل: تعداد کم بود.' };
export function PlanScreen() {
  const id = useSearchParams().get('id'), { ready } = useMe();
  /* تا معلوم شدن ورود صبر می‌کنیم تا یک بار و با نقش درست بگیریم */
  const { data: p, error, loading, savedAt, reload } = useGet<PlanView>(id && ready ? `/plans/${id}` : null);
  if (!id || error) return <Screen><Top /><Empty title={!id || error?.code === 'not_found' ? 'این برنامه پیدا نشد' : 'برنامه باز نشد'} text={!id || error?.code === 'not_found' ? 'شاید لینک کامل نباشد یا برنامه برای شما در دسترس نباشد.' : errorText(error)}>{!id || error?.code === 'not_found' ? <LinkBtn href="/">دیدن برنامه‌های دیگر</LinkBtn> : <Btn onClick={() => void reload()}>دوباره امتحان کنید</Btn>}</Empty></Screen>;
  if (!p || (loading && !p)) return <Screen><Top /><Loading /></Screen>;
  return <Plan key={p.id} p={p} savedAt={savedAt} reload={() => void reload()} />;
}

function Plan({ p, savedAt, reload }: { p: PlanView; savedAt: number | null; reload: () => void }) {
  const { me } = useMe(), login = useLoginHref(), act = useAct(), [open, setOpen] = useState<Open>(null), [welcome, setWelcome] = useState(false);
  const host = p.role === 'host', member = p.role === 'companion', pv = p.private, st = p.my_request?.status, before = p.state === 'open' || p.state === 'full', over = p.state === 'ended' || p.state === 'cancelled';
  const photo = p.route_photos[0] ? fileSrc(p.route_photos[0]) : placePhoto(p.place_id);
  useEffect(() => {
    if (!member || !before) return;
    const k = 'bia.joined.' + p.id; if (localStorage.getItem(k)) return;
    localStorage.setItem(k, '1'); setWelcome(true);
  }, [member, before, p.id]);
  const note = !host && !member && st ? OVER[st] : '';
  const dead = !host && !member && p.role !== 'applicant' && (p.state !== 'open' || (!!st && ['rejected', 'removed', 'expired', 'full', 'time_conflict', 'closed'].includes(st)));
  const post = (path: string, body?: unknown) => () => api('POST', path, body ?? {});
  const inv = p.invitation, why = p.cannot_reason;

  const cta = host ? (p.state === 'returned' ? <LinkBtn href={`/new/?edit=${p.id}`}>اصلاح برنامه</LinkBtn> : pv?.can_rate ? <LinkBtn href={`/rate/?id=${p.id}`}>امتیاز به همراه‌ها</LinkBtn> : pv?.chat_open && p.companions_count > 0 ? <LinkBtn href={`/chat/?k=plan&id=${p.id}`}><Icon n="chat" />گفت‌وگوی گروه</LinkBtn> : null)
    : member ? (pv?.can_rate ? <LinkBtn href={`/rate/?id=${p.id}`}>امتیاز به همراه‌ها</LinkBtn> : pv?.chat_open ? <LinkBtn href={`/chat/?k=plan&id=${p.id}`}><Icon n="chat" />گفت‌وگوی گروه</LinkBtn> : null)
    : st === 'pending' ? <><p className="fn">{p.host.name} تا {deadline(p.my_request!.expires_at)} فرصت جواب دارد</p><Btn k="wh" busy={act.busy === 'w'} onClick={() => act.run('w', post(`/requests/${p.my_request!.id}/withdraw`), 'درخواست پس گرفته شد')}>پس گرفتن درخواست</Btn></>
    : over || p.state === 'running' ? null
    : why?.error === 'unauthorized' ? <LinkBtn href={login}>درخواست همراهی</LinkBtn>
    : inv ? <InviteAnswer p={p} act={act} />
    : why?.error === 'profile_incomplete' ? <><p className="fn">{errorText({ code: why.error, detail: why.detail })}</p><LinkBtn href="/setup/?edit=1">کامل کردن پروفایل</LinkBtn></>
    : why ? <><p className="fn">{errorText({ code: why.error, detail: why.detail })}</p><Btn disabled>درخواست همراهی</Btn></>
    : <Btn onClick={() => setOpen('request')}>درخواست همراهی</Btn>;

  return <Screen bare cta={cta} float={<><BackBtn glass /><span style={{ display: 'flex', gap: 8 }}><HelpButton />{!over && (!host || before) && <button type="button" className="rd gl" aria-label="فرستادن لینک برنامه" onClick={() => void sharePlan(p)}><ShareIcon /></button>}</span></>}>
    <div className="hero" style={photo ? bg(photo) : { background: '#5d7a5a' }}>{!photo && <RouteThumb placeId={p.place_id} pad={44} low={104} />}<div className="tx"><h1>{p.title}</h1><p>{pv ? `${dayText(p.day)}، ${hm(pv.starts_at)} تا ${hm(pv.ends_at)}` : `${dayText(p.day)}، ${PART[p.part]}`}</p></div></div>
    <div className="pg">
      <div className="nm">
        <div><b>{p.activity === 'hike' ? `${num(p.ascent_m ?? 0)} متر` : `${dec(p.distance_km ?? 0)} کیلومتر`}</b><span className="fn">{p.activity === 'hike' ? 'صعود' : 'مسافت'}</span></div>
        <div><b>{LEVEL[p.level]}</b><span className="fn">سطح</span></div>
        <div><b>{dayText(p.day).split(' ')[0]}</b><span className="fn">{pdate(p.day)}، {PART[p.part]}</span></div>
      </div>

      {savedAt && <Msg icon="clock">اینترنت وصل نیست. این اطلاعات از {deadline(savedAt > 1e11 ? Math.round(savedAt / 1000) : savedAt)} است.</Msg>}
      {p.state === 'cancelled' && <Msg icon="x">این برنامه لغو شده است.{p.cancel_reason && ` ${CANCELLED[p.cancel_reason]}`}</Msg>}
      {p.state === 'ended' && <Msg ok icon="ok">این برنامه تمام شده است.</Msg>}
      {p.state === 'running' && <Msg ok icon="clock">این برنامه در جریان است.</Msg>}
      {note && <Msg icon="clock">{note}</Msg>}
      {inv && !host && !member && <Msg ok icon="group">{inv.from.name} شما را به این برنامه دعوت کرده است. {inv.from_host ? 'با قبول کردن، همراه برنامه می‌شوید.' : `با قبول کردن، درخواست شما برای ${p.host.name} فرستاده می‌شود.`}</Msg>}
      {welcome && pv && <Fade><div className="bl" style={{ background: '#E6F2EA' }}><h2>همراه این برنامه شدید</h2><p className="sub">{p.host.name} منتظر شماست: {dayText(p.day)} ساعت {hm(pv.starts_at)}، {pv.meet_text}</p></div></Fade>}
      {st === 'pending' && <div className="bl"><h3>منتظر جواب {p.host.name}</h3><p className="sub">تا {deadline(p.my_request!.expires_at)} فرصت جواب دارد و وسط این مدت یک بار به او یادآوری می‌شود. بعد از آن درخواست خودش باطل می‌شود.</p><Link className="lk" href={`/chat/?k=request&id=${p.my_request!.id}`}>پیام به {p.host.name}</Link></div>}
      {pv?.time_conflict && <TimeChoice p={p} act={act} />}
      {p.report_notice && <Msg>دربارهٔ این برنامه گزارشی در حال بررسی است. می‌توانید بدون ثبت غیبت انصراف بدهید.</Msg>}
      {p.women_only && <Msg ok>فقط خانم‌ها این برنامه را می‌بینند. خانم یا آقا بودن را خود کاربر اعلام کرده و بیا آن را بررسی نکرده است.</Msg>}
      {p.blocked_person_here && !over && <Msg icon="ban">کسی که مسدود کرده‌اید همراه این برنامه است.</Msg>}
      {(host || member) && <NoShowBox plan={p} onChange={reload} />}

      {host && <HostRequests p={p} act={act} />}
      {p.common.length > 0 && !host && <><Head t={`شما و ${p.host.name}`} /><div className="list">{p.common.map((c) => <div className="row" key={c} style={{ minHeight: 48 }}><Icon n="ok" /><span className="g">{c}</span></div>)}</div></>}

      <Head t={host ? 'برنامهٔ شما' : 'برگزارکننده'} />
      <div className="list"><Link className="row" href={host ? '/me/' : `/user/?id=${p.host.id}`}><Avatar p={pv?.host ?? p.host} /><span className="g"><h3>{p.host.name}</h3><span className="fn">{ratingText(p.host.rating)}، {p.host.attended_of ? `${fa(p.host.attended)} حضور از ${fa(p.host.attended_of)} برنامه` : 'هنوز برنامه‌ای نرفته'}</span></span><Icon n="chev" c="chv" /></Link>{p.note && <p className="row sub" style={{ display: 'block', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{p.note}</p>}</div>

      <Head t="همراه‌ها" note={`${fa(p.companions_count)} نفر از ${fa(p.capacity)} نفر`} />
      <div className="list">
        {pv ? pv.companions.map((c, i) => { const mine = c.id === me?.id, body = <><Avatar p={c} /><h3 className="g">{c.name}{mine ? ' (شما)' : ''}</h3></>;
          return <div key={c.id || i} style={{ display: 'flex', alignItems: 'center' }}>{c.id ? <Link className="row g" href={mine ? '/me/' : `/user/?id=${c.id}`}>{body}{!(host && before) && <Icon n="chev" c="chv" />}</Link> : <div className="row g">{body}</div>}{host && before && c.id && <button type="button" className="rd" aria-label={`کنار گذاشتن ${c.name}`} style={{ color: 'var(--l2)', marginInlineEnd: 8 }} onClick={() => setOpen({ remove: c })}><Icon n="x" /></button>}</div>; })
          : p.companion_initials.length > 0 && <div className="row"><span className="avs">{p.companion_initials.slice(0, 6).map((n, i) => <span className="av ltx" key={i} style={{ fontSize: 13 }}>{n}</span>)}</span><span className="g fn">{p.companions_count > 6 ? `و ${fa(p.companions_count - 6)} نفر دیگر. ` : ''}اسم و عکس بعد از قبول شدن دیده می‌شود</span></div>}
        {!p.companions_count && <p className="row sub">هنوز کسی اضافه نشده است</p>}
        {(host || member) && before && p.left > 0 && <button type="button" className="row" onClick={() => setOpen('invite')}><Icon n="plus" /><span className="g" style={{ color: 'var(--at)', fontWeight: 600 }}>دعوت از همراه‌های من</span></button>}
      </div>

      <Head t="قرار" />
      <div className="list">
        <div className="row"><Icon n="pin" /><span className="g">{pv ? <span style={{ overflowWrap: 'anywhere' }}>{pv.meet_text}</span> : `محدودهٔ ${placeName(p.place_id)}`}{!pv && <span className="fn" style={{ display: 'block' }}>ساعت و محل دقیق بعد از قبول شدن باز می‌شود</span>}</span></div>
        {pv && <><div className="row"><Icon n="clock" /><span className="g">حرکت</span><span className="v">{dayText(p.day)}، {hm(pv.starts_at)}</span></div><div className="row"><Icon n="clock" /><span className="g">برگشت</span><span className="v">{dayText(p.day)}، {hm(pv.ends_at)}</span></div></>}
        <div className="row"><Icon n="lvl" /><span className="g">سطح {LEVEL[p.level]}<span className="fn" style={{ display: 'block' }}>{levelText(p.activity, p.level)}</span></span></div>
      </div>

      <Head t="هزینهٔ مشترک" />
      {p.cost ? <><div className="list"><div className="row"><span className="g">جمع هزینه</span><span className="v">{toman(p.cost.total)}</span></div><div className="row"><span className="g">{host || member ? 'سهم هر نفر' : 'سهم شما'} با تعداد فعلی</span><span className="v">{p.cost.now_exact ? '' : 'حدود '}{toman(p.cost.now)}</span></div><div className="row"><span className="g">سهم هر نفر اگر ظرفیت پر شود</span><span className="v">{p.cost.full_exact ? '' : 'حدود '}{toman(p.cost.full)}</span></div></div><p className="fn" style={{ margin: '8px 4px 0' }}>بین همهٔ حاضران، با خود برگزارکننده، تقسیم می‌شود.</p></> : <div className="list"><div className="row"><Icon n="group" /><span className="g">هزینهٔ مشترک ندارد</span></div></div>}

      {p.needs.length > 0 && <><Head t="همراه خودتان بیاورید" /><Needs id={p.id} items={p.needs} /></>}
      {!host && p.route_photos.length > 0 && <><Head t="عکس‌های مسیر" /><Photos urls={p.route_photos} /></>}
      {(p.state === 'running' || p.state === 'ended') && <PlanMedia planId={p.id} canAdd={!!pv?.can_media} />}
      {host && <HostTools p={p} act={act} />}
      {member && before && <button type="button" className="lk" style={{ margin: '12px 4px' }} onClick={() => setOpen('leave')}>انصراف از این برنامه</button>}
      {dead && <Similar p={p} />}
    </div>
    {open === 'request' && <RequestSheet p={p} onClose={() => setOpen(null)} />}
    {open === 'invite' && <InviteSheet planId={p.id} onClose={() => setOpen(null)} />}
    {open === 'leave' && <Sheet title="انصراف از برنامه" onClose={() => setOpen(null)}><p className="sub">جای شما برای یک نفر دیگر باز می‌شود و {p.host.name} خبردار می‌شود. انصراف پیش از ساعت حرکت غیبت حساب نمی‌شود.</p><Btn k="dg" busy={act.busy === 'l'} onClick={async () => { if (await act.run('l', post(`/plans/${p.id}/leave`), 'انصراف شما ثبت شد')) { localStorage.removeItem('bia.joined.' + p.id); closeSheet(); } }}>انصراف می‌دهم</Btn><Btn k="wh" onClick={closeSheet}>می‌مانم</Btn></Sheet>}
    {open && typeof open === 'object' && <RemoveSheet p={p} who={open.remove} act={act} onClose={() => setOpen(null)} />}
  </Screen>;
}

type Act = ReturnType<typeof useAct>;
const ShareIcon = () => <svg className="ic" viewBox="0 0 24 24" aria-hidden><path d="M12 15V4M8 7.500 12 3.500l4 4M6 11H5v9h14v-9h-1" /></svg>;

function InviteAnswer({ p, act }: { p: PlanView; act: Act }) {
  const i = p.invitation!, why = p.cannot_reason, stop = why && !(i.from_host && ['refused_before', 'weekly_cap', 'profile_incomplete'].includes(why.error)) ? errorText({ code: why.error, detail: why.detail }) : '';
  return <>{stop && <p className="fn">{stop}</p>}<div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 10 }}><Btn k="wh" busy={act.busy === 'd'} onClick={() => act.run('d', () => api('POST', `/invitations/${i.id}/decline`, {}), 'دعوت رد شد. به او خبر داده نمی‌شود')}>نه، ممنون</Btn><Btn disabled={!!stop} busy={act.busy === 'a'} onClick={() => act.run('a', () => api('POST', `/invitations/${i.id}/accept`, {}), i.from_host ? 'همراه این برنامه شدید' : 'درخواست شما فرستاده شد')}>قبول دعوت</Btn></div></>;
}

function TimeChoice({ p, act }: { p: PlanView; act: Act }) {
  const c = p.private!.time_conflict!, [pick, setPick] = useState<string | null>(null), other = useGet<PlanView>(`/plans/${c.other_plan_id}`).data, stay = pick === p.id, hosted = other?.role === 'host';
  const lose = !stay ? `همراهی شما در «${p.title}» لغو می‌شود و ${p.host.name} خبردار می‌شود.` : hosted ? `برگزارکنندهٔ «${c.other_title}» خود شما هستید. آن برنامه کامل لغو می‌شود و به همراه‌هایش خبر داده می‌شود.` : other?.role === 'applicant' ? `درخواست شما برای «${c.other_title}» بسته می‌شود.` : `همراهی شما در «${c.other_title}» لغو می‌شود.`;
  return <><div className="bl"><h3>دو برنامهٔ شما هم‌زمان شده‌اند</h3><p className="sub">ساعت این برنامه عوض شده و با «{c.other_title}» یکی می‌شود. تا {deadline(c.decide_by)} انتخاب کنید؛ وگرنه همراهی شما در این برنامه لغو می‌شود.</p><div style={{ display: 'grid', gap: 8, marginTop: 12 }}><Btn onClick={() => setPick(p.id)}>همین برنامه را نگه می‌دارم</Btn><Btn k="sec" onClick={() => setPick(c.other_plan_id)}>برنامهٔ دیگر را نگه می‌دارم</Btn></div></div>
    {pick && <Sheet title={stay ? 'این برنامه می‌ماند؟' : `«${c.other_title}» می‌ماند؟`} onClose={() => setPick(null)}><p className="sub">{lose}</p><Btn k={stay && hosted ? 'dg' : 'pro'} busy={act.busy === 'tc'} disabled={stay && !other} onClick={async () => { if (await act.run('tc', () => api('POST', `/plans/${p.id}/time-choice`, { keep: pick }), 'انتخاب شما ثبت شد')) closeSheet(); }}>{stay && hosted ? 'لغو برنامهٔ خودم و ماندن در این' : 'همین را نگه می‌دارم'}</Btn><Btn k="wh" onClick={closeSheet}>بازگشت</Btn></Sheet>}</>;
}

function RequestSheet({ p, onClose }: { p: PlanView; onClose: () => void }) {
  const { me } = useMe(), act = useAct(), my = me?.levels[p.activity], [t, setT] = useState(p.level_warning && my ? `سلام، سطح من ${LEVEL[my]} است. این مسیر برایم مناسب است؟` : '');
  return <Sheet title={`درخواست همراهی با ${p.host.name}`} onClose={onClose}><p className="sub">{p.title}، {dayText(p.day)}، {PART[p.part]}</p>
    {p.level_warning && my && <Msg icon="lvl">سطح این برنامه {LEVEL[p.level]} است و سطح شما در {ACTIVITY[p.activity]} {LEVEL[my]}. {p.host.name} سطح شما را می‌بیند؛ بهتر است از او بپرسید.</Msg>}
    {p.blocked_person_here && <Msg icon="ban">کسی که مسدود کرده‌اید همراه این برنامه است.</Msg>}
    <textarea className="fd" value={t} maxLength={400} onChange={(e) => setT(e.target.value)} placeholder={`پیام کوتاه برای ${p.host.name}، اگر حرفی دارید`} aria-label="پیام همراه درخواست" />
    {p.cost && <div className="list"><div className="row"><span className="g">سهم شما از هزینه<span className="fn" style={{ display: 'block' }}>با تعداد فعلی</span></span><span className="v">{p.cost.now_exact ? '' : 'حدود '}{toman(p.cost.now)}</span></div></div>}
    <Btn busy={act.busy === 'r'} onClick={async () => { if (await act.run('r', () => api('POST', `/plans/${p.id}/requests`, { text: t.trim() }), p.auto_accept ? undefined : 'درخواست شما فرستاده شد')) closeSheet(); }}>فرستادن درخواست</Btn>
    <p className="fn" style={{ textAlign: 'center', marginTop: 10 }}>{p.auto_accept ? 'در این رویداد، درخواست همان لحظه قبول می‌شود.' : `${p.host.name} پروفایل کامل شما را می‌بیند. ساعت و محل دقیق بعد از قبول شدن برای شما باز می‌شود.`}</p></Sheet>;
}

/** تیک‌ها فقط برای خود کاربر و در همین گوشی است */
function Needs({ id, items }: { id: string; items: string[] }) {
  const key = 'bia.needs.' + id, [on, set] = useState<string[]>([]);
  useEffect(() => { try { set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { /* خالی می‌ماند */ } }, [key]);
  const flip = (n: string) => { const x = on.includes(n) ? on.filter((a) => a !== n) : [...on, n]; set(x); localStorage.setItem(key, JSON.stringify(x)); };
  return <div className="list">{items.map((n) => <button type="button" key={n} role="checkbox" aria-checked={on.includes(n)} className={'row' + (on.includes(n) ? ' on' : '')} onClick={() => flip(n)}><span className="g">{n}</span><span className="ck"><Icon n="ok" /></span></button>)}</div>;
}

function Similar({ p }: { p: PlanView }) {
  const { data } = useGet<{ items: PlanCard[] }>(`/plans/${p.id}/similar`), href = `/new/?place=${p.place_id}&activity=${p.activity}&part=${p.part}`;
  if (!data) return null;
  return <><Head t="برنامه‌های مشابه" />{data.items.length ? <div className="list">{data.items.slice(0, 4).map((x) => <PlanRow key={x.id} p={x} />)}</div> : <div className="bl" style={{ marginTop: 0 }}><p className="sub">فعلاً برنامهٔ مشابهی نیست. می‌توانید خودتان برنامه بگذارید.</p><div style={{ marginTop: 12 }}><LinkBtn k="sec" href={href}>گذاشتن برنامهٔ مشابه</LinkBtn></div></div>}</>;
}
