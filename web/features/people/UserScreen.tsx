'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { PersonFull, UserView } from '@shared/contract.ts';
import { fa } from '@shared/format.ts';
import { useGet, useMe } from '@/lib/api.ts';
import { Avatar, Btn, Empty, Head, Icon, LinkBtn, Loading, Screen, Top } from '@/ui/index.tsx';
import { InviteSheet } from '@/features/plans/InviteSheet.tsx';
import { PersonMenu } from '@/features/safety/PersonMenu.tsx';
import { StoryRing } from '@/features/stories/StoryRing.tsx';
import { AddBtn, AnswerBtns, RemoveSheet, UndoBtn, usePair } from '@/features/companions/pair.tsx';
import { Comments, ErrorBox, Numbers, ProfileRows, Stale } from './parts.tsx';
export function UserScreen() {
  const id = useSearchParams().get('id') ?? '', r = useRouter(), { me } = useMe(), q = useGet<UserView>(id ? `/users/${encodeURIComponent(id)}` : null), v = q.data;
  const [sheet, setSheet] = useState<'invite' | 'menu' | 'remove' | null>(null), pair = usePair(q.reload), close = () => setSheet(null);
  if (!id || q.error?.code === 'not_found') return <Screen><Top /><Empty title="این پروفایل در دسترس نیست" text="شاید حساب بسته شده باشد یا یکی از شما دیگری را مسدود کرده باشد."><LinkBtn href="/" k="sec">دیدن نقشه</LinkBtn></Empty></Screen>;
  if (!v) return <Screen><Top />{q.error ? <ErrorBox e={q.error} retry={q.reload} /> : <Loading />}</Screen>;
  if (v.blocked) return <Screen><Top /><Empty title={`${v.person.name} را مسدود کرده‌اید`} text="پروفایل و برنامه‌های همدیگر را نمی‌بینید."><LinkBtn href="/safety/" k="sec">مسدودشده‌ها</LinkBtn></Empty></Screen>;
  const p = v.person, full = v.full ? (p as PersonFull) : null, self = me?.id === p.id, busy = pair.busy === p.id;
  return <><Screen cta={!self && v.companion === 'yes' ? <Btn onClick={() => setSheet('invite')}>دعوت به برنامه</Btn> : undefined}>
    <Top end={self ? undefined : <button type="button" className="rd w" aria-label={`مسدود کردن یا گزارش ${p.name}`} onClick={() => (me ? setSheet('menu') : r.push('/login/?next=' + encodeURIComponent(`/user/?id=${id}`)))}><Icon n="more" /></button>} />
    <Stale at={q.savedAt} />
    <div className="who"><Avatar p={p} big /><div style={{ minWidth: 0 }}><h1 style={{ fontSize: 24, lineHeight: '34px', overflowWrap: 'anywhere' }}>{p.name}</h1>
      <p className="sub">{full ? [full.age != null && `${fa(full.age)} ساله`, full.job, full.neighborhood].filter(Boolean).join('، ') : p.age_range && `${p.age_range} ساله`}</p>
      {!!p.hosted_count && <p className="sub">{fa(p.hosted_count)} بار برگزارکننده</p>}</div></div>
    <Numbers p={p} />
    {!full && <p className="fn" style={{ margin: '10px 4px 0' }}>{p.photo ? '' : 'عکس، '}سن دقیق، شغل و محله بعد از قبول شدن در یک برنامه دیده می‌شود.</p>}
    {v.stories.length > 0 && <div style={{ marginTop: 16 }}><StoryRing items={v.stories} /></div>}
    {!self && v.companion !== 'none' && <div className="list" style={{ marginTop: 20 }}>
      {v.companion === 'yes' ? <>{v.companion_id && <Link className="row" href={`/chat/?k=companion&id=${v.companion_id}`}><Icon n="chat" /><span className="g"><h3>گفت‌وگو</h3><span className="fn">در همراه‌های شماست</span></span><Icon n="chev" c="chv" /></Link>}
        <button type="button" className="row" onClick={() => setSheet('remove')}><Icon n="x" /><span className="g">برداشتن از همراه‌ها</span></button></>
        : <div className="row"><Icon n="group" /><span className="g"><h3>{v.companion === 'received' ? 'می‌خواهد همراه شما باشد' : 'همراه‌های من'}</h3><span className="fn">{v.companion === 'sent' ? `منتظر قبول کردن ${p.name}` : 'با هم به برنامه رفته‌اید'}</span></span>
          {v.companion === 'sent' ? <UndoBtn busy={busy} onClick={() => pair.undo(p)} /> : v.companion === 'received' ? <AnswerBtns busy={busy} yes={() => pair.accept(p)} no={() => pair.decline(p)} /> : <AddBtn busy={busy} onClick={() => pair.add(p)} />}</div>}</div>}
    {!self && p.common.length > 0 && <><Head t="با شما" /><div className="list">{p.common.map((x) => <div className="row" key={x} style={{ minHeight: 48 }}><Icon n="ok" /><span className="g">{x}</span></div>)}</div></>}
    <ProfileRows p={p} />
    <Comments p={p} />
  </Screen>
    {/* برگه‌ها بیرون از Screen‌اند تا با صفحه نلغزند */}
    {sheet === 'invite' && <InviteSheet userId={p.id} onClose={close} />}
    {sheet === 'menu' && <PersonMenu userId={p.id} name={p.name} onClose={close} onBlocked={() => r.replace('/safety/')} />}
    {sheet === 'remove' && <RemoveSheet p={p} pair={pair} onClose={close} />}
  </>;
}
