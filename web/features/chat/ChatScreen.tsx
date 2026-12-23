'use client';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, token, useGet, useMe, ApiFail } from '@/lib/api.ts';
import { cacheDrop, outbox, type Unsent } from '@/lib/offline.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, BackBtn, Btn, Empty, Icon, LinkBtn, Loading, Msg, Screen, Sheet, Top, closeSheet } from '@/ui/index.tsx';
import { PersonMenu } from '@/features/safety/PersonMenu.tsx';
import { fa, hm } from '@shared/format.ts';
import { dayOf, telIn } from '@shared/rules.ts';
import type { MessageView, PersonMini, PlanView, ThreadKind, ThreadRow, ThreadView } from '@shared/contract.ts';
import { resend, sendNew, threadPath } from './send.ts';
import { pastDay, savedText } from './time.ts';
import css from './chat.module.css';

const QUICK: Record<ThreadKind, string[]> = { plan: ['ده دقیقه دیر می‌رسم', 'رسیدم سر قرار', 'کجایید؟'], companion: ['این هفته می‌آیید؟', 'کجا برویم؟'], request: [] };
const KINDS: string[] = ['plan', 'request', 'companion'];
const none: Unsent[] = [];
export const useOutbox = () => useSyncExternalStore(outbox.subscribe, outbox.all, () => none);

export function ChatScreen() {
  const q = useSearchParams(), k = q.get('k') ?? '', id = q.get('id') ?? '', { me, ready } = useMe(), r = useRouter();
  const out = ready && !me && !token();
  useEffect(() => { if (out) r.replace(`/login/?next=${encodeURIComponent(`/chat/?k=${k}&id=${id}`)}`); }, [out, k, id, r]);
  if (!KINDS.includes(k) || !id) return <Screen><Top /><Empty title="این گفت‌وگو پیدا نشد"><LinkBtn href="/chats/" k="sec">همهٔ گفت‌وگوها</LinkBtn></Empty></Screen>;
  if (!ready || out) return <Screen><Top /><Loading /></Screen>;
  return <Thread key={k + id} kind={k as ThreadKind} id={id} />;
}

function Thread({ kind, id }: { kind: ThreadKind; id: string }) {
  const path = threadPath(kind, id), { data: t, error, savedAt, reload } = useGet<ThreadView>(path);
  const mineOut = useOutbox().filter((m) => m.kind === kind && m.id === id);
  const got = new Set(t?.messages.map((m) => m.client_id)), unsent = mineOut.filter((m) => !got.has(m.client_id));
  const [menu, setMenu] = useState<null | 'who' | PersonMini>(null), pick = useRef<PersonMini | null>(null);
  const [far, setFar] = useState(false), [visible, setVisible] = useState(true);
  const body = useRef<HTMLDivElement>(null), near = useRef(true), first = useRef(true);
  const last = t?.messages.at(-1)?.id ?? 0, count = (t?.messages.length ?? 0) + unsent.length;

  /* پیامی که به سرور رسیده ولی جوابش گم شده بود، از صف برداشته می‌شود */
  useEffect(() => { for (const m of mineOut) if (got.has(m.client_id)) void outbox.drop(m.client_id); });
  /* دسترسی از دست رفته: نسخهٔ گوشی هم پاک می‌شود */
  useEffect(() => { if (error && (error.code === 'not_found' || error.code === 'closed' || error.code === 'forbidden')) void cacheDrop(path); }, [error, path]);
  useEffect(() => { const f = () => setVisible(document.visibilityState === 'visible'); f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  useEffect(() => { if (visible && last && !savedAt) api('POST', '/threads/seen', { kind, id, last_id: last }).catch(() => {}); }, [visible, last, savedAt, kind, id]);

  const down = (smooth: boolean) => { const b = body.current; if (b) b.scrollTo({ top: b.scrollHeight, behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'auto' }); };
  useLayoutEffect(() => {
    if (!count) return;
    if (first.current) { first.current = false; down(false); }
    else if (near.current) down(true); else setFar(true);
  }, [count, last]);
  /* باز شدن کیبورد یا عوض شدن بلندی نوار پایین، آخرین پیام را نمی‌پوشاند */
  useEffect(() => { const b = body.current; if (!b) return; const o = new ResizeObserver(() => { if (near.current) down(false); }); o.observe(b); if (b.firstElementChild) o.observe(b.firstElementChild); return () => o.disconnect(); }, [!!t]);

  if (!t) {
    if (!error) return <Screen><Top /><Loading /></Screen>;
    const off = error.code === 'offline', old = error.code === 'closed';
    return <Screen><Top /><Empty title={off ? 'اینترنت وصل نیست' : old ? 'این گفت‌وگو پاک شده است' : error.code === 'not_found' ? 'این گفت‌وگو در دسترس شما نیست' : 'گفت‌وگو باز نشد'}
      text={off ? 'این گفت‌وگو هنوز روی این گوشی ذخیره نشده است. بعد از وصل شدن دوباره امتحان کنید.' : old ? 'گفت‌وگوی گروه تا ۳۰ روز بعد از پایان برنامه باز است.' : error.code === 'not_found' ? 'گفت‌وگو فقط برای همراه‌های همان برنامه باز است.' : errorText(error)}>
      {off || !['closed', 'not_found'].includes(error.code) ? <Btn k="sec" onClick={reload}>دوباره امتحان کنید</Btn> : <LinkBtn href="/chats/" k="sec">همهٔ گفت‌وگوها</LinkBtn>}</Empty></Screen>;
  }

  const head = <>{t.other ? <Avatar p={t.other} /> : <span className={css.group}><Icon n="group" /></span>}<span className="g"><h1 className="el">{t.title}</h1><span className="fn el">{t.subtitle}</span></span></>;
  const to = t.plan_id ? `/plan/?id=${t.plan_id}` : t.other ? `/user/?id=${t.other.id}` : null;
  return <>
    <div className={css.page + ' ent'}>
      <header className={css.head}>
        <BackBtn />
        {to ? <Link href={to} className={css.who} aria-label={t.plan_id ? `${t.title}، ${t.subtitle}، دیدن برنامه` : `پروفایل ${t.title}`}>{head}</Link> : <div className={css.who}>{head}</div>}
        <button type="button" className="rd w" aria-label="گزارش یا مسدود کردن" onClick={() => setMenu(t.other ?? 'who')}><Icon n="more" /></button>
      </header>
      {savedAt != null && <div className={css.bar} role="status">{savedText(savedAt)}</div>}
      <div className={css.body} ref={body} onScroll={(e) => { const b = e.currentTarget; near.current = b.scrollHeight - b.scrollTop - b.clientHeight < 90; if (near.current && far) setFar(false); }}>
        <div className={'log ' + css.log} role="log" aria-label="پیام‌ها">
          {!count && <p className={'sub ' + css.none}>{kind === 'request' ? 'هنوز پیامی نیست.' : 'هنوز پیامی نیست. شمارهٔ شما به همراه‌ها نشان داده نمی‌شود.'}</p>}
          {t.messages.map((m, i) => <Bubble key={m.id} m={m} prev={t.messages[i - 1]} group={kind === 'plan'} />)}
          {unsent.map((m) => <Pending key={m.client_id} m={m} />)}
        </div>
      </div>
      <Foot t={t} far={far} onDown={() => { near.current = true; setFar(false); down(true); }} onSend={() => { near.current = true; }} />
    </div>
    {menu === 'who' && t.plan_id && <WhoSheet planId={t.plan_id} messages={t.messages} onPick={(p) => { pick.current = p; closeSheet(); }} onClose={() => { setMenu(pick.current); pick.current = null; }} />}
    {menu && menu !== 'who' && <PersonMenu userId={menu.id} name={menu.name} planId={t.plan_id ?? undefined} onClose={() => setMenu(null)} />}
  </>;
}

function Bubble({ m, prev, group }: { m: MessageView; prev?: MessageView; group: boolean }) {
  const day = !prev || dayOf(prev.at) !== dayOf(m.at), same = !day && !!prev?.author && !!m.author && prev.mine === m.mine && prev.author.id === m.author.id;
  return <Fragment>
    {day && <p className={css.day}>{pastDay(m.at)}</p>}
    {!m.author ? <p className={css.sys}>{m.body}</p>
      : <div className={`bb${m.mine ? ' me' : ''}${same ? '' : ' ' + css.first}`}>{group && !m.mine && !same && <b>{m.author.name}</b>}{m.body}<time>{hm(m.at)}</time></div>}
  </Fragment>;
}
/** پیامی که هنوز نرفته است؛ فقط با دکمهٔ خود کاربر دوباره فرستاده می‌شود */
function Pending({ m }: { m: Unsent }) {
  const failed = m.state === 'failed';
  return <div className={css.un}>
    <div className={`bb me ${failed ? css.failed : m.state === 'sending' ? css.wait : ''}`}>{m.body}<time>{hm(m.at)}</time></div>
    {m.state === 'sending' && <div className={css.state} role="status">در حال فرستادن</div>}
    {failed && <div className={css.state} role="status"><span>{m.refused ? errorText(new ApiFail(m.refused as ApiFail['code'])) : 'فرستاده نشد'}</span>
      {m.refused ? <button type="button" className={css.del} onClick={() => void outbox.drop(m.client_id)}>پاک کردن</button> : <button type="button" onClick={() => void resend(m)}>دوباره بفرست</button>}</div>}
  </div>;
}

const CLOSED: Record<NonNullable<ThreadView['closed_reason']>, string> = {
  pending_over: 'این درخواست دیگر منتظر جواب نیست و گفت‌وگوی خصوصی آن فقط خواندنی است.',
  expired: 'مهلت جواب این درخواست تمام شد و گفت‌وگو فقط خواندنی است.',
  cap: 'هر ۵ پیام پیش از قبول شدن را فرستاده‌اید. بعد از قبول شدن، گفت‌وگوی گروه باز می‌شود.',
};
function Foot({ t, far, onDown, onSend }: { t: ThreadView; far: boolean; onDown: () => void; onSend: () => void }) {
  const [text, setText] = useState(''), [err, setErr] = useState(''), input = useRef<HTMLInputElement>(null);
  const over = !t.can_write && t.closed_reason !== 'cap';
  /* بعد از قبول شدن، ادامهٔ گفت‌وگو در گروه برنامه است */
  const rows = useGet<{ items: ThreadRow[] }>(over && t.plan_id ? '/me/threads' : null), group = rows.data?.items.some((x) => x.kind === 'plan' && x.id === t.plan_id);
  const send = async (body: string, typed: boolean) => {
    body = body.trim(); if (!body) return;
    if (t.kind === 'request' && telIn(body)) return setErr(errorText(new ApiFail('phone_in_text')));
    setErr(''); if (typed) setText(''); onSend();
    const e = await sendNew(t.kind, t.id, body);
    if (e) { setErr(errorText(e)); if (typed) setText((x) => x || body); }
  };
  const pill = far && <button type="button" className={css.new} onClick={onDown}>پیام تازه</button>;
  if (!t.can_write) return <div className={css.foot}>{pill}<Msg icon="lock">{t.closed_reason ? CLOSED[t.closed_reason] : errorText(new ApiFail('read_only'))}</Msg>
    {t.plan_id && <div style={{ marginTop: 10 }}>{group ? <LinkBtn href={`/chat/?k=plan&id=${t.plan_id}`}>گفت‌وگوی گروه</LinkBtn> : <LinkBtn href={`/plan/?id=${t.plan_id}`} k="wh">دیدن برنامه</LinkBtn>}</div>}</div>;
  return <div className={css.foot}>
    {pill}
    {(QUICK[t.kind].length > 0) && <div className={'hs ' + css.quick}>
      {t.kind === 'companion' && t.other && <Link href={`/new/?with=${t.other.id}`} className="chip on">برنامهٔ تازه با {t.other.name}</Link>}
      {QUICK[t.kind].map((x) => <button type="button" key={x} className="chip" onClick={() => void send(x, false)}>{x}</button>)}</div>}
    <form className="say" style={{ margin: 0 }} onSubmit={(e: FormEvent) => { e.preventDefault(); void send(text, true); input.current?.focus(); }}>
      <input ref={input} value={text} onChange={(e) => { setText(e.target.value); if (err) setErr(''); }} placeholder="پیام" aria-label="متن پیام" autoComplete="off" enterKeyHint="send" maxLength={400} aria-invalid={!!err} />
      <button type="submit" className="rd" aria-label="فرستادن"><Icon n="back" c="fl" /></button>
    </form>
    {err ? <p className="err" role="alert">{err}</p> : t.left_messages != null && <p className={'fn ' + css.left}>{fa(t.left_messages)} پیام دیگر پیش از قبول شدن می‌توانید بفرستید.</p>}
  </div>;
}

/** در گروه: اول انتخاب می‌شود گزارش دربارهٔ چه کسی است */
function WhoSheet({ planId, messages, onPick, onClose }: { planId: string; messages: MessageView[]; onPick: (p: PersonMini) => void; onClose: () => void }) {
  const { me } = useMe(), { data, loading } = useGet<PlanView>(`/plans/${planId}`);
  const all = new Map<string, PersonMini>();
  for (const p of [...(data?.private ? [data.private.host, ...data.private.companions] : []), ...messages.flatMap((m) => (m.author ? [m.author] : []))]) if (p.id && p.id !== me?.id && !all.has(p.id)) all.set(p.id, { id: p.id, name: p.name, photo: p.photo });
  return <Sheet onClose={onClose} title="گزارش یا مسدود کردن چه کسی؟">
    {all.size ? <div className="list">{[...all.values()].map((p) => <button type="button" key={p.id} className="row" onClick={() => onPick(p)}><Avatar p={p} /><h3 className="g">{p.name}</h3><Icon n="chev" c="chv" /></button>)}</div>
      : loading ? <Loading /> : <p className="sub" style={{ marginTop: 8 }}>هنوز کس دیگری در این گروه نیست.</p>}
  </Sheet>;
}
