'use client';
import Link from 'next/link';
import type { InvitationView, MyPlans, PlanView } from '@shared/contract.ts';
import { deadline, fa } from '@shared/format.ts';
import { api, useGet, useMe } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Btn, Empty, Head, Icon, LinkBtn, Loading, Msg, Screen } from '@/ui/index.tsx';
import { PlanRow, Thumb, seats, useAct, whenText } from './bits.tsx';

const strong = (t: string) => <b style={{ color: 'var(--at)' }}>{t}</b>;
const joined = (p: PlanView) => (p.private?.time_conflict ? strong('با برنامهٔ دیگر شما هم‌زمان شده است') : p.state === 'running' ? 'در جریان' : `همراه ${p.host.name}`);
const hosting = (p: PlanView) => { const n = p.hosting?.requests.length ?? 0; return n ? strong(`${fa(n)} درخواست تازه`) : p.state === 'waiting_review' ? 'منتظر تأیید تیم «بیا»' : p.state === 'returned' ? strong('برای اصلاح برگشته است') : p.state === 'running' ? strong('در جریان؛ وقتی برگشتید «تمام شد» را بزنید') : `${fa(p.companions_count)} نفر از ${fa(p.capacity)} نفر`; };
const past = (p: PlanView) => (p.private?.can_rate ? strong('امتیاز بدهید') : p.state === 'cancelled' ? 'لغو شد' : p.role === 'host' ? 'برگزارکننده بودید' : `همراه ${p.host.name}`);
const List = ({ t, items, note }: { t: string; items: PlanView[]; note: (p: PlanView) => React.ReactNode }) => (items.length ? <><Head t={t} /><div className="list">{items.map((p) => <PlanRow key={p.id} p={p} note={note(p)} />)}</div></> : null);

export function MyPlansScreen() {
  const { me, ready } = useMe(), { data, error, savedAt, reload } = useGet<MyPlans>(me ? '/me/plans' : null);
  const top = <div className="top"><h1>برنامه‌ها</h1>{me && <Link className="rd w" href="/new/" aria-label="گذاشتن برنامه"><Icon n="plus" /></Link>}</div>;
  if (ready && !me) return <Screen tabs>{top}<Empty title="برنامه‌هایتان این‌جا می‌آید" text="با کد دعوت وارد شوید تا درخواست بدهید یا خودتان برنامه بگذارید."><LinkBtn href={`/login/?next=${encodeURIComponent('/plans/')}`}>ورود</LinkBtn><div style={{ height: 8 }} /><LinkBtn k="sec" href="/">دیدن برنامه‌ها روی نقشه</LinkBtn></Empty></Screen>;
  if (error) return <Screen tabs>{top}<Empty title="برنامه‌ها باز نشد" text={errorText(error)}><Btn onClick={() => void reload()}>دوباره امتحان کنید</Btn></Empty></Screen>;
  if (!data) return <Screen tabs>{top}<Loading /></Screen>;
  const none = !data.hosting.length && !data.joined.length && !data.waiting.length && !data.invitations.length && !data.past.length;
  return <Screen tabs>{top}
    {savedAt && <Msg icon="clock">اینترنت وصل نیست. آخرین اطلاعات ذخیره‌شده را می‌بینید.</Msg>}
    <div className="list" style={{ marginTop: 8 }}><Link className="row" href="/chats/"><Icon n="chat" /><h3 className="g">گفت‌وگوها</h3><Icon n="chev" c="chv" /></Link></div>
    {none && <Empty title="هنوز برنامه‌ای ندارید" text="از روی نقشه برنامه‌ای انتخاب کنید یا خودتان برنامه بگذارید."><LinkBtn href="/">دیدن برنامه‌ها روی نقشه</LinkBtn><div style={{ height: 8 }} /><LinkBtn k="sec" href="/new/">گذاشتن برنامه</LinkBtn></Empty>}
    {data.invitations.length > 0 && <><Head t="دعوت‌ها" /><div className="list">{data.invitations.map((i) => <Invite key={i.id} i={i} />)}</div></>}
    <List t="برنامه‌هایی که گذاشته‌اید" items={data.hosting} note={hosting} />
    <List t="پیش رو" items={data.joined} note={joined} />
    <List t="منتظر جواب" items={data.waiting} note={(p) => (p.my_request ? `${p.host.name} تا ${deadline(p.my_request.expires_at)} فرصت جواب دارد` : p.host.name)} />
    <List t="گذشته" items={data.past} note={past} />
  </Screen>;
}

function Invite({ i }: { i: InvitationView }) {
  const act = useAct(), p = i.plan;
  return <div><Link className="row" href={`/plan/?id=${p.id}`}><Thumb placeId={p.place_id} /><span className="g"><h3>{p.title}</h3><span className="sub" style={{ display: 'block' }}>{whenText(p)}</span><span className="fn">دعوت از {i.from.name}، {seats(p)}</span></span><Icon n="chev" c="chv" /></Link>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 8, padding: '0 16px 14px' }}><Btn k="sec" style={{ height: 44, color: 'var(--l)' }} busy={act.busy === 'd'} onClick={() => act.run('d', () => api('POST', `/invitations/${i.id}/decline`, {}), 'دعوت رد شد. به او خبر داده نمی‌شود')}>نه، ممنون</Btn><Btn style={{ height: 44 }} busy={act.busy === 'a'} onClick={() => act.run('a', () => api('POST', `/invitations/${i.id}/accept`, {}), i.from_host ? 'همراه این برنامه شدید' : 'درخواست شما فرستاده شد')}>قبول دعوت</Btn></div></div>;
}
