'use client';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { CompanionView, Me } from '@shared/contract.ts';
import { fa, joint } from '@shared/format.ts';
import { refreshMe, signOut, token, useGet, useMe } from '@/lib/api.ts';
import { Avatar, Btn, Head, Icon, LinkBtn, Loading, Screen, Sheet, closeSheet, type IconName } from '@/ui/index.tsx';
import { HelpButton } from '@/features/safety/HelpButton.tsx';
import { Comments, ErrorBox, Numbers, ProfileRows } from './parts.tsx';
const Go = ({ href, i, t, note, n }: { href: string; i: IconName; t: string; note?: ReactNode; n?: number }) => <Link className="row" href={href}><Icon n={i} /><span className="g"><h3>{t}</h3>{note && <span className="fn el">{note}</span>}</span>{!!n && <span className="v">{fa(n)}</span>}<Icon n="chev" c="chv" /></Link>;
export function MeScreen() {
  const { me, ready } = useMe();
  if (me) return <Mine me={me} />;
  if (!ready) return <Screen tabs><div className="top"><h1>پروفایل</h1></div><Loading /></Screen>;
  if (token()) return <Screen tabs><div className="top"><h1>پروفایل</h1></div><ErrorBox e={{ code: 'offline' }} retry={() => void refreshMe()} /><div className="list" style={{ marginTop: 16 }}><HelpButton row /></div></Screen>;
  return <Screen tabs><div className="top"><h1>پروفایل</h1></div>
    <div className="bl"><h2>هنوز وارد نشده‌اید</h2><p className="sub">نقشه و برنامه‌ها را بدون حساب می‌بینید. برای درخواست دادن و گذاشتن برنامه، با کد دعوت وارد شوید.</p>
      <div style={{ marginTop: 16, display: 'grid', gap: 8 }}><LinkBtn href="/login/?next=/me/">ورود با کد دعوت</LinkBtn><LinkBtn href="/setup/?edit=1" k="sec">نوشتن جواب‌ها</LinkBtn></div></div>
    <p className="fn" style={{ margin: '10px 4px 16px' }}>جواب‌هایی که الان بنویسید روی همین گوشی می‌ماند و با ورود به حساب شما وصل می‌شود.</p>
    <div className="list"><HelpButton row /><Go href="/terms/" i="flag" t="شرایط استفاده" /></div></Screen>;
}
function Mine({ me }: { me: Me }) {
  const c = useGet<{ items: CompanionView[] }>('/me/companions'), [out, setOut] = useState(false), [busy, setBusy] = useState(false);
  const yes = (c.data?.items ?? []).filter((x) => x.state === 'yes'), ask = (c.data?.items ?? []).filter((x) => x.state === 'received').length;
  const about = [me.age != null && `${fa(me.age)} ساله`, me.job, me.neighborhood].filter(Boolean).join('، ');
  return <><Screen tabs><div className="top"><h1>پروفایل</h1><Link className="lk" href="/setup/?edit=1">ویرایش</Link></div>
    <div className="who"><Avatar p={me} big /><div style={{ minWidth: 0 }}><h2 style={{ overflowWrap: 'anywhere' }}>{me.name}</h2><p className="sub">{about}</p>{!!me.hosted_count && <p className="sub">{fa(me.hosted_count)} بار برگزارکننده</p>}</div></div>
    <Numbers p={me} />
    <div className="list" style={{ marginTop: 20 }}>
      <Go href="/news/" i="clock" t="خبرها" n={me.unseen_news} note={me.unseen_news ? 'خبر ندیده دارید' : 'خبر تازه‌ای نیست'} />
      <Go href="/chats/" i="chat" t="گفت‌وگوها" />
      <Go href="/companions/" i="group" t="همراه‌های من" n={yes.length} note={ask ? `${fa(ask)} نفر ${ask > 1 ? 'می‌خواهند' : 'می‌خواهد'} همراه شما ${ask > 1 ? 'باشند' : 'باشد'}` : yes.length ? joint(yes.slice(0, 3).map((x) => x.person.name)) : c.data ? 'هنوز کسی را اضافه نکرده‌اید' : undefined} /></div>
    <ProfileRows p={me} all />
    <Comments p={me} mine />
    <Head t="ایمنی و حساب" /><div className="list"><HelpButton row />
      <Go href="/safety/" i="ban" t="مسدودشده‌ها و گزارش‌ها" />
      <Go href="/terms/" i="flag" t="شرایط استفاده" />
      {me.is_operator && <Go href="/op/" i="lst" t="صفحهٔ اپراتور" />}
      <button type="button" className="row" onClick={() => setOut(true)}><Icon n="back" /><span className="g"><h3>خروج از حساب</h3></span></button></div>
  </Screen>
    {/* برگه بیرون از Screen است تا با صفحه نلغزد */}{out && <Sheet title="از حساب خارج می‌شوید؟" onClose={() => setOut(false)}><p className="sub">برای ورود دوباره، همان کد دعوت خودتان لازم است.</p><Btn k="dg" busy={busy} onClick={async () => { setBusy(true); closeSheet(); await signOut(); }}>خروج</Btn><Btn k="wh" onClick={closeSheet}>انصراف</Btn></Sheet>}</>;
}
