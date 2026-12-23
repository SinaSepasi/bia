'use client';
import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { api, changed, fileSrc, useGet, useMe } from '@/lib/api.ts';
import type { ApiFail } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Head, Icon, Msg, Seg, Sheet, closeSheet, toast } from '@/ui/index.tsx';
import type { MediaView, PlanView } from '@shared/contract.ts';
import { Portal } from '@/features/safety/overlay.tsx';
import { shrink } from './image.ts';
import { Viewer } from './Viewer.tsx';
import c from './stories.module.css';

function AddSheet({ planId, file, onClose }: { planId: string; file: Blob; onClose: () => void }) {
  const plan = useGet<PlanView>(`/plans/${planId}`).data, [kind, setKind] = useState<'photo' | 'story'>('photo'), [aud, setAud] = useState<'members' | 'all'>('members'), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const src = useMemo(() => URL.createObjectURL(file), [file]); useEffect(() => () => URL.revokeObjectURL(src), [src]);
  const ended = plan?.state === 'ended', all = plan?.women_only ? 'همهٔ خانم‌ها' : 'همه';
  async function send() {
    setBusy(true); setErr('');
    try { await api('POST', `/plans/${planId}/media?kind=${kind}&audience=${aud}`, file); toast(kind === 'story' ? 'استوری گذاشته شد' : 'عکس گذاشته شد'); closeSheet(); changed(); }
    catch (e) { setErr((e as ApiFail).code === 'not_now' ? 'عکس و استوری از ساعت حرکت تا سه روز بعد از پایان برنامه گذاشته می‌شود.' : errorText(e)); setBusy(false); }
  }
  return <Portal><Sheet title="عکس یا استوری" onClose={onClose}>
    <img className={c.prev} src={src} alt="عکسی که انتخاب کرده‌اید" />
    <div style={{ marginTop: 14 }}><Seg items={[['photo', 'عکس'], ['story', 'استوری']]} value={kind} onChange={setKind} /></div>
    <p className="fn" style={{ margin: '8px 4px 0' }}>{kind === 'photo' ? 'در صفحهٔ همین برنامه می‌ماند و ۳۰ روز بعد از پایان پاک می‌شود.' : 'تا ۴۸ ساعت بعد از پخش شدن دیده می‌شود.'}</p>
    <p className="q" style={{ marginTop: 16 }}>چه کسی ببیند؟</p>
    <Seg items={[['members', 'همراه‌های این برنامه'], ['all', all]]} value={aud} onChange={setAud} />
    {aud === 'all' && <Msg>{ended ? `برنامه تمام شده است و ${all} از همین حالا آن را می‌بینند.` : `همراه‌ها همین حالا می‌بینند. بقیه${plan?.women_only ? "ٔ خانم‌ها" : ""} فقط بعد از پایان برنامه می‌بینند، تا جای شما در لحظه معلوم نباشد.`}</Msg>}
    <p className="fn" style={{ margin: '12px 4px 0' }}>هر کس در این برنامه بوده است می‌تواند آن را بردارد.</p>
    {err && <p className="err" role="alert">{err}</p>}
    <Btn busy={busy} onClick={() => void send()}>{busy ? 'در حال فرستادن' : kind === 'story' ? 'گذاشتن استوری' : 'گذاشتن عکس'}</Btn>
    <Btn k="wh" onClick={closeSheet}>انصراف</Btn>
  </Sheet></Portal>;
}

/** عکس‌ها و استوری‌های یک برنامه. canAdd را از private.can_media بدهید. */
export function PlanMedia({ planId, canAdd }: { planId: string; canAdd: boolean }) {
  const { me } = useMe(), g = useGet<{ items: MediaView[] }>(`/plans/${planId}/media`);
  const [view, setView] = useState<{ items: MediaView[]; start: number } | null>(null), [file, setFile] = useState<Blob | null>(null);
  const items = g.data?.items ?? [], photos = items.filter((m) => m.kind === 'photo');
  const groups = new Map<string, MediaView[]>(); for (const m of items) if (m.kind === 'story') groups.set(m.owner.id, [m, ...(groups.get(m.owner.id) ?? [])]);
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    try { setFile(await shrink(f)); } catch { toast('این عکس باز نشد. عکس دیگری انتخاب کنید.'); }
  }
  if (!items.length && !canAdd) return null;
  return <section aria-label="عکس و استوری">
    <Head t="عکس و استوری" />
    {groups.size > 0 && <div className="hs" style={{ gap: 10, marginBottom: 14 }}>{[...groups.values()].map((l) => <button type="button" key={l[0].owner.id} className={c.one} onClick={() => setView({ items: l, start: 0 })} aria-label={`دیدن استوری‌های ${l[0].owner.name}`}>
      <span className={c.ring} style={{ width: 70, margin: '0 auto' }}><Avatar p={l[0].owner} /></span><span className={c.nm}>{l[0].owner.id === me?.id ? 'شما' : l[0].owner.name}</span></button>)}</div>}
    <div className="ph">
      {canAdd && <label className="add"><Icon n="plus" />{items.length ? 'افزودن' : 'اولین عکس'}<input type="file" accept="image/*" onChange={(e) => void pick(e)} aria-label="انتخاب عکس یا استوری" /></label>}
      {photos.map((m, i) => <button type="button" key={m.id} className={c.tile} onClick={() => setView({ items: photos, start: i })} aria-label={`عکس ${m.owner.name}`}><img src={fileSrc(m.url)} alt="" loading="lazy" /></button>)}
    </div>
    {g.error && <p className="err">{errorText(g.error)}</p>}
    {view && <Viewer items={view.items} start={view.start} onClose={() => setView(null)} />}
    {file && <AddSheet planId={planId} file={file} onClose={() => setFile(null)} />}
  </section>;
}
