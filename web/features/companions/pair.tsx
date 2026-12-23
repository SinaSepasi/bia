'use client';
import { useState } from 'react';
import type { PersonMini, UserView } from '@shared/contract.ts';
import { api } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Btn, Sheet, closeSheet, toast } from '@/ui/index.tsx';
/** کارهای «همراه‌های من»؛ busy شناسهٔ کسی است که کارش در حال انجام است */
export function usePair(reload: () => Promise<void> | void) {
  const [busy, setBusy] = useState<string | null>(null);
  const go = async (p: PersonMini, f: (u: string) => Promise<string>) => { if (busy) return; setBusy(p.id); try { toast(await f(`/me/companions/${encodeURIComponent(p.id)}`)); } catch (e) { toast(errorText(e)); } await reload(); setBusy(null); };
  const put = (p: PersonMini) => go(p, async (u) => ((await api<{ state: UserView['companion'] }>('PUT', u)).state === 'yes' ? `${p.name} حالا در همراه‌های شماست` : `برای ${p.name} فرستاده شد`));
  return {
    busy, add: put, accept: put,
    decline: (p: PersonMini) => go(p, async (u) => { await api('POST', u + '/decline'); return 'رد شد. به او خبر داده نمی‌شود'; }),
    undo: (p: PersonMini) => go(p, async (u) => { await api('DELETE', u); return 'پس گرفته شد'; }),
    remove: (p: PersonMini) => go(p, async (u) => { await api('DELETE', u); return `${p.name} از همراه‌ها برداشته شد`; }),
  };
}
type B = { busy?: boolean; onClick: () => void };
const pill = { height: 44, borderRadius: 22 };
export const AddBtn = ({ busy, onClick }: B) => <button type="button" className="chip on" style={pill} disabled={busy} onClick={onClick}>افزودن</button>;
export const UndoBtn = ({ busy, onClick }: B) => <button type="button" className="lk" style={{ color: 'var(--l2)' }} disabled={busy} onClick={onClick}>پس گرفتن</button>;
export const AnswerBtns = ({ busy, yes, no }: { busy?: boolean; yes: () => void; no: () => void }) => <><button type="button" className="lk" style={{ color: 'var(--l2)', minWidth: 44, justifyContent: 'center' }} disabled={busy} onClick={no}>رد</button><button type="button" className="chip on" style={pill} disabled={busy} onClick={yes}>قبول</button></>;
export const RemoveSheet = ({ p, pair, onClose }: { p: PersonMini; pair: ReturnType<typeof usePair>; onClose: () => void }) => <Sheet title={`${p.name} از همراه‌ها برداشته شود؟`} onClose={onClose}>
  <p className="sub">برنامه‌هایی که با هم دارید سر جایش می‌ماند. به {p.name} خبر نمی‌دهیم، ولی گفت‌وگوی دونفره برای هر دو بسته می‌شود.</p>
  <Btn k="dg" onClick={() => { closeSheet(); void pair.remove(p); }}>برداشتن</Btn><Btn k="wh" onClick={closeSheet}>انصراف</Btn></Sheet>;
