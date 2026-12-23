'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, refreshMe, token, useGet, useMe } from '@/lib/api.ts';
import { errorText } from '@/lib/errors.ts';
import { Btn, Empty, Head, Icon, LinkBtn, Loading, Screen, Top } from '@/ui/index.tsx';
import { hm } from '@shared/format.ts';
import type { NewsItem } from '@shared/contract.ts';
import { pastDay, savedText } from '@/features/chat/time.ts';
import css from '@/features/chat/chat.module.css';
import { newsLine } from './text.ts';

export function NewsScreen() {
  const { me, ready } = useMe(), r = useRouter(), out = ready && !me && !token();
  useEffect(() => { if (out) r.replace('/login/?next=/news/'); }, [out, r]);
  const { data, error, savedAt, reload } = useGet<{ items: NewsItem[] }>(ready && !out ? '/me/news' : null);
  /* نشان «تازه» تا وقتی صفحه باز است می‌ماند، هرچند روی سرور دیده‌شده ثبت شده باشد */
  const fresh = useRef(new Set<number>()); for (const n of data?.items ?? []) if (!n.seen) fresh.current.add(n.id);
  const last = data?.items[0] && !data.items[0].seen && savedAt == null ? data.items[0].id : 0;
  useEffect(() => { if (last) api('POST', '/me/news/seen', { last }).then(refreshMe, () => {}); }, [last]);
  const days: [string, NewsItem[]][] = [];
  for (const n of data?.items ?? []) { const d = pastDay(n.at); if (days.at(-1)?.[0] === d) days.at(-1)![1].push(n); else days.push([d, [n]]); }
  return <Screen><Top title="خبرها" />
    {savedAt != null && <div className={css.bar} style={{ margin: '0 0 4px' }} role="status">{savedText(savedAt)}</div>}
    {!data ? error ? <Empty title={error.code === 'offline' ? 'اینترنت وصل نیست' : 'خبرها باز نشد'} text={error.code === 'offline' ? 'خبرها هنوز روی این گوشی ذخیره نشده است. بعد از وصل شدن دوباره امتحان کنید.' : errorText(error)}><Btn k="sec" onClick={reload}>دوباره امتحان کنید</Btn></Empty> : <Loading />
      : !days.length ? <Empty title="هنوز خبری نیست" text="جواب درخواست‌ها و تغییر برنامه‌هایتان اینجا می‌آید."><LinkBtn href="/">دیدن برنامه‌ها روی نقشه</LinkBtn></Empty>
      : days.map(([d, items]) => <section key={d}><Head t={d} /><div className="list">{items.map((n) => {
        const l = newsLine(n), isNew = fresh.current.has(n.id);
        return <Link key={n.id} href={l.href} className="row" style={{ alignItems: 'flex-start' }}><span className="nob"><Icon n={l.icon} /></span>
          <span className="g"><span style={{ display: 'block', fontSize: 15, lineHeight: '24px', fontWeight: isNew ? 600 : 400 }}>{l.text}</span><span className="fn">{l.note}</span></span><span className="fn" style={{ flex: 'none', lineHeight: '24px' }}>{hm(n.at)}</span>
          {isNew && <span role="img" aria-label="تازه" style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--fill)', marginTop: 8, flex: 'none' }} />}</Link>; })}</div></section>)}
  </Screen>;
}
