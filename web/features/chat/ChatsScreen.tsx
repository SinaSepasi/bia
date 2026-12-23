'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { token, useGet, useMe } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Avatar, Btn, Empty, Icon, LinkBtn, Loading, Screen, Top } from '@/ui/index.tsx';
import { fa } from '@shared/format.ts';
import type { ThreadRow } from '@shared/contract.ts';
import { useOutbox } from './ChatScreen.tsx';
import { savedText, shortWhen } from './time.ts';
import css from './chat.module.css';

export function ChatsScreen() {
  const { me, ready } = useMe(), r = useRouter(), out = ready && !me && !token();
  useEffect(() => { if (out) r.replace('/login/?next=/chats/'); }, [out, r]);
  const { data, error, savedAt, reload } = useGet<{ items: ThreadRow[] }>(ready && !out ? '/me/threads' : null), unsent = useOutbox().filter((m) => m.state === 'failed');
  return <Screen><Top title="گفت‌وگوها" />
    {savedAt != null && <div className={css.bar} style={{ margin: '0 0 12px' }} role="status">{savedText(savedAt)}</div>}
    {!data ? error ? <Empty title={error.code === 'offline' ? 'اینترنت وصل نیست' : 'گفت‌وگوها باز نشد'} text={error.code === 'offline' ? 'گفت‌وگوها هنوز روی این گوشی ذخیره نشده است. بعد از وصل شدن دوباره امتحان کنید.' : errorText(error)}><Btn k="sec" onClick={reload}>دوباره امتحان کنید</Btn></Empty> : <Loading />
      : !data.items.length ? <Empty title="هنوز گفت‌وگویی ندارید" text="وقتی به برنامه‌ای درخواست بدهید یا همراه برنامه‌ای شوید، گفت‌وگویش اینجا می‌آید."><LinkBtn href="/">دیدن برنامه‌ها روی نقشه</LinkBtn></Empty>
      : <div className="list">{data.items.map((t) => {
        const fail = unsent.some((m) => m.kind === t.kind && m.id === t.id);
        return <Link key={t.kind + t.id} href={`/chat/?k=${t.kind}&id=${t.id}`} className="row">
          {t.other ? <Avatar p={t.other} /> : <span className="nob"><Icon n="group" /></span>}
          <span className="g"><h3 className="el">{t.title}{(t.plan_title || t.kind === 'companion') && <span className="fn" style={{ fontWeight: 400 }}>، {t.plan_title ?? 'همراه شما'}</span>}</h3><span className="fn el" style={fail ? { color: 'var(--at)' } : t.unread ? { color: 'var(--l)', fontWeight: 500 } : undefined}>{fail ? 'یک پیام فرستاده نشد' : t.last || 'هنوز پیامی نیست'}</span></span>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flex: 'none' }}><span className="fn">{shortWhen(t.at)}</span>
            {t.unread > 0 ? <span className="bdg" style={{ position: 'static', padding: '0 5px', minWidth: 20, height: 20, lineHeight: '20px', borderRadius: 10 }} aria-label={`${fa(t.unread)} پیام خوانده‌نشده`}>{fa(t.unread)}</span> : <span style={{ height: 20 }} />}</span>
        </Link>; })}</div>}
  </Screen>;
}
