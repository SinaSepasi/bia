'use client';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { CompanionView, PersonMini } from '@shared/contract.ts';
import { WEEKDAY, dayOf } from '@shared/rules.ts';
import { dayText, joint } from '@shared/format.ts';
import { token, useGet, useMe } from '@/lib/api.ts';
import { Avatar, Empty, Head, Icon, LinkBtn, Loading, Screen, Top } from '@/ui/index.tsx';
import { InviteSheet } from '@/features/plans/InviteSheet.tsx';
import { ErrorBox, Stale } from '@/features/people/parts.tsx';
import { satFirst } from '@/features/people/profile.ts';
import { AddBtn, AnswerBtns, RemoveSheet, UndoBtn, usePair } from './pair.tsx';
const last = (c: CompanionView) => c.last_plan && `${c.last_plan}${c.last_plan_at ? `، ${dayText(dayOf(c.last_plan_at))}` : ''}`;
const Row = ({ c, note, children }: { c: CompanionView; note?: ReactNode; children?: ReactNode }) => <div className="row"><Link className="row g" style={{ padding: 0, minHeight: 44 }} href={`/user/?id=${c.person.id}`}><Avatar p={c.person} /><span className="g"><h3 className="el">{c.person.name}</h3><span className="fn" style={{ display: 'block' }}>{last(c)}</span>{note && <span className="fn" style={{ display: 'block' }}>{note}</span>}</span></Link>{children}</div>;
export function Companions() {
  const { me, ready } = useMe(), signed = !!me || (typeof window !== 'undefined' && ready && !!token());
  const q = useGet<{ items: CompanionView[] }>(signed ? '/me/companions' : null), pair = usePair(q.reload);
  const [sheet, setSheet] = useState<{ k: 'invite' | 'remove'; p: PersonMini } | null>(null), close = () => setSheet(null);
  const by = (s: CompanionView['state']) => (q.data?.items ?? []).filter((c) => c.state === s), got = by('received'), yes = by('yes'), sent = by('sent'), sug = by('suggest');
  const body = !ready ? <Loading /> : !signed ? <Empty title="اول وارد شوید" text="همراه‌های شما به حسابتان وصل‌اند."><LinkBtn href="/login/?next=/companions/">ورود با کد دعوت</LinkBtn></Empty>
    : !q.data ? (q.error ? <ErrorBox e={q.error} retry={q.reload} /> : <Loading />) : <>
      <Stale at={q.savedAt} />
      {got.length > 0 && <><Head t="می‌خواهند همراه شما باشند" /><div className="list">{got.map((c) => <Row key={c.person.id} c={c}><AnswerBtns busy={pair.busy === c.person.id} yes={() => pair.accept(c.person)} no={() => pair.decline(c.person)} /></Row>)}</div></>}
      {yes.length > 0 ? <><Head t="همراه‌ها" /><div className="list">{yes.map((c) => <div key={c.person.id}>
        <Row c={c} note={c.common_days.length ? `${joint(satFirst(c.common_days).map((d) => WEEKDAY[d]))} هر دو آزادید` : 'روز آزاد مشترکی ثبت نشده'}><button type="button" className="rd fch" aria-label={`برداشتن ${c.person.name} از همراه‌ها`} onClick={() => setSheet({ k: 'remove', p: c.person })}><Icon n="x" /></button></Row>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: '0 16px 14px' }}>{c.id && <Link className="btn sec" style={{ height: 44 }} href={`/chat/?k=companion&id=${c.id}`}>گفت‌وگو</Link>}<button type="button" className="btn pro" style={{ height: 44 }} onClick={() => setSheet({ k: 'invite', p: c.person })}>دعوت به برنامه</button></div></div>)}</div></>
        : got.length || sug.length ? null : <Empty title="هنوز همراهی ندارید" text="بعد از هر برنامه می‌توانید کسانی را که با آن‌ها رفته‌اید اضافه کنید."><LinkBtn href="/">دیدن برنامه‌ها</LinkBtn></Empty>}
      {sug.length > 0 && <><Head t="با هم رفته‌اید" /><div className="list">{sug.map((c) => <Row key={c.person.id} c={c}><AddBtn busy={pair.busy === c.person.id} onClick={() => pair.add(c.person)} /></Row>)}</div></>}
      {sent.length > 0 && <><Head t="منتظر قبول کردن" /><div className="list">{sent.map((c) => <Row key={c.person.id} c={c}><UndoBtn busy={pair.busy === c.person.id} onClick={() => pair.undo(c.person)} /></Row>)}</div></>}</>;
  return <><Screen><Top /><h1>همراه‌های من</h1><p className="sub">کسانی که با آن‌ها رفته‌اید و هر دو خواسته‌اید دوباره با هم بروید. این فهرست را فقط خودتان می‌بینید.</p>{body}</Screen>
    {sheet?.k === 'invite' && <InviteSheet userId={sheet.p.id} onClose={close} />}
    {sheet?.k === 'remove' && <RemoveSheet p={sheet.p} pair={pair} onClose={close} />}</>;
}
