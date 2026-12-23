'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CompanionView, MyPlans, PlanView } from '@shared/contract.ts';
import { api, useGet } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Icon, Loading, closeSheet } from '@/ui/index.tsx';
import { Sheet, Thumb, seats, useAct, whenText } from './bits.tsx';
/** دعوت: با userId فهرست برنامه‌های من، با planId فهرست همراه‌های من. بستن فقط با closeSheet یا رفتن به صفحهٔ دیگر */
export function InviteSheet(props: { userId?: string; planId?: string; onClose: () => void }) { return props.planId ? <Companions planId={props.planId} onClose={props.onClose} /> : <Plans userId={props.userId!} onClose={props.onClose} />; }

function Plans({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { data, error } = useGet<MyPlans>('/me/plans'), act = useAct(), router = useRouter();
  const list = [...(data?.hosting ?? []), ...(data?.joined ?? [])].filter((p) => p.state === 'open' && !p.private?.companions.some((c) => c.id === userId)).sort((a, b) => a.day.localeCompare(b.day));
  return <Sheet title="دعوت به برنامه" onClose={onClose}>
    {error ? <p className="err">{errorText(error)}</p> : !data ? <Loading /> : <><p className="sub">{list.length ? 'به کدام برنامه دعوت می‌کنید؟' : 'هنوز برنامهٔ پیش رویی ندارید که جای خالی داشته باشد.'}</p>
      {list.length > 0 && <div className="list">{list.map((p) => <button type="button" className="row" key={p.id} disabled={!!act.busy} aria-busy={act.busy === p.id} onClick={async () => { if (await act.run(p.id, () => api('POST', `/plans/${p.id}/invitations`, { user_id: userId }), 'دعوت ثبت شد')) closeSheet(); }}><Thumb placeId={p.place_id} /><span className="g"><h3>{p.title}</h3><span className="fn">{whenText(p)}، {seats(p)}</span></span><Icon n="chev" c="chv" /></button>)}</div>}
      <Btn k={list.length ? 'sec' : 'pro'} onClick={() => router.replace(`/new/?with=${userId}`)}>برنامهٔ تازه با این همراه</Btn><p className="fn" style={{ textAlign: 'center', marginTop: 10 }}>دعوت جا نگه نمی‌دارد؛ هر کس زودتر قبول کند، جا برای اوست.</p></>}
  </Sheet>;
}

function Companions({ planId, onClose }: { planId: string; onClose: () => void }) {
  const { data, error } = useGet<{ items: CompanionView[] }>('/me/companions'), plan = useGet<PlanView>(`/plans/${planId}`).data, act = useAct(), router = useRouter(), [sent, setSent] = useState<string[]>([]);
  const inside = new Set([plan?.host.id, ...(plan?.private?.companions.map((c) => c.id) ?? [])]), list = data?.items.filter((c) => c.state === 'yes' && !inside.has(c.person.id));
  return <Sheet title="دعوت از همراه‌های من" onClose={onClose}>
    {error ? <p className="err">{errorText(error)}</p> : !list || !plan ? <Loading /> : list.length ? <><p className="sub">{plan.role === 'host' ? 'هر کس قبول کند، بدون درخواست جدا اضافه می‌شود.' : `بعد از قبول دعوت، درخواستش برای ${plan.host.name} می‌رود.`}</p>
      <div className="list">{list.map(({ person: c, last_plan }) => { const ok = sent.includes(c.id); return <div className="row" key={c.id}><Avatar p={c} /><span className="g"><h3>{c.name}</h3>{last_plan && <span className="fn">آخرین بار: {last_plan}</span>}</span><button type="button" className={'chip' + (ok ? ' f' : ' on')} style={{ height: 44, borderRadius: 22 }} disabled={ok || !!act.busy} aria-busy={act.busy === c.id} onClick={async () => { if (await act.run(c.id, () => api('POST', `/plans/${planId}/invitations`, { user_id: c.id }))) setSent((s) => [...s, c.id]); }}>{ok ? 'ثبت شد' : 'دعوت'}</button></div>; })}</div>
      <p className="fn" style={{ textAlign: 'center', marginTop: 10 }}>دعوت جا نگه نمی‌دارد؛ هر کس زودتر قبول کند، جا برای اوست.</p></>
      : <><p className="sub">{data!.items.some((c) => c.state === 'yes') ? 'همهٔ همراه‌هایتان در این برنامه هستند.' : 'هنوز همراهی ندارید. بعد از یک برنامهٔ مشترک، می‌توانید همدیگر را به همراه‌ها اضافه کنید.'}</p><Btn k="wh" onClick={() => router.replace('/companions/')}>همراه‌های من</Btn></>}
  </Sheet>;
}
