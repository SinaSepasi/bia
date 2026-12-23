'use client';
import type { ReactNode } from 'react';
import type { Activity, PersonFull, PersonPublic } from '@shared/contract.ts';
import { ACTIVITY, LEVEL, QUESTIONS, WEEKDAY, dayOf } from '@shared/rules.ts';
import { deadline, dec, fa, joint, pdate } from '@shared/format.ts';
import { placeOf } from '@shared/places.ts';
import { Btn, Empty, Head, Icon, Msg } from '@/ui/index.tsx';
import { errorText } from '@/lib/errors.ts';
import { satFirst } from './profile.ts';
export const ACTS: Activity[] = ['hike', 'walk', 'run'];
export const ErrorBox = ({ e, retry, title }: { e: unknown; retry?: () => void; title?: string }) => <Empty title={title ?? 'باز نشد'} text={errorText(e)}>{retry && <Btn k="sec" onClick={retry}>دوباره</Btn>}</Empty>;
export const Stale = ({ at }: { at: number | null }) => (at ? <Msg icon="clock">اینترنت وصل نیست. این اطلاعات مال {deadline(at > 1e11 ? at / 1000 : at)} است.</Msg> : null);
export const Numbers = ({ p }: { p: PersonPublic }) => !p.attended_of && !p.rating_count ? <div className="nm"><div><b>هنوز برنامه‌ای نرفته</b><span className="fn">امتیاز و حضور بعد از اولین برنامه می‌آید</span></div></div> : <div className="nm">
  <div>{p.rating == null ? <b>ندارد</b> : <b>{dec(Math.round(p.rating * 10) / 10)} از ۵</b>}<span className="fn">{p.rating_count ? `امتیاز از ${fa(p.rating_count)} نظر` : 'امتیاز'}</span></div>
  <div><b>{fa(p.plans_count)}</b><span className="fn">برنامه</span></div>
  <div><b>{fa(p.attended)} از {fa(p.attended_of)}</b><span className="fn">حضور سر قرار</span></div></div>;
const Line = ({ k, v }: { k: string; v: ReactNode }) => <div className="row"><span className="sub" style={{ flex: 'none' }}>{k}</span><span className="g" style={{ textAlign: 'end' }}>{v || <span className="fn">مشخص نشده</span>}</span></div>;
const isFull = (p: PersonPublic | PersonFull): p is PersonFull => 'free_days' in p;
/** سطح، جواب‌ها و علاقه‌ها؛ all یعنی خالی‌ها هم «مشخص نشده» بیایند (پروفایل خودم) */
export function ProfileRows({ p, all }: { p: PersonPublic | PersonFull; all?: boolean }) {
  const full = isFull(p) ? p : null, rows: ReactNode[] = [];
  for (const a of ACTS) if (all || p.levels[a]) rows.push(<div className="row" key={a}><Icon n={a} /><span className="g">{ACTIVITY[a]}</span>{p.levels[a] ? <span className="v">{LEVEL[p.levels[a]!]}</span> : <span className="fn">مشخص نشده</span>}</div>);
  if (full && (all || full.free_days.length)) rows.push(<Line key="d" k="روزهای آزاد" v={joint(satFirst(full.free_days).map((d) => WEEKDAY[d]))} />);
  if (full && (all || full.places.length)) rows.push(<Line key="p" k="جاهای همیشگی" v={joint(full.places.map((x) => placeOf(x)?.name ?? '').filter(Boolean))} />);
  QUESTIONS.forEach((q, i) => { const a = p.answers[i]; if (all || a != null) rows.push(<Line key={i} k={q.q} v={a == null ? null : q.a[a]} />); });
  if (all || p.interests.length) rows.push(<Line key="i" k="علاقه‌ها" v={joint(p.interests)} />);
  return <><Head t="در مسیر" /><div className="list">{rows.length ? rows : <p className="row sub">هنوز چیزی ننوشته است</p>}</div></>;
}
export const Comments = ({ p, mine }: { p: PersonPublic; mine?: boolean }) => <><Head t="نظر همراه‌ها" note={mine ? undefined : 'فقط کسانی که با او رفته‌اند'} /><div className="list">{p.comments.length ? p.comments.map((c, i) => <div key={i} style={{ padding: '10px 16px 14px' }}>
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><span role="img" aria-label={`${fa(c.stars)} ستاره از ۵`} className="stars" style={{ gap: 2 }}>{[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= c.stars ? 'on' : ''} style={n <= c.stars ? undefined : { color: '#D6D6DB' }}><Icon n="star" c="s" /></span>)}</span><span className="fn">{c.plan_title}، {pdate(dayOf(c.at))}</span></div>
  <p style={{ marginTop: 4, overflowWrap: 'anywhere' }}>{c.text}</p></div>) : <p className="row sub">هنوز نظری نوشته نشده است</p>}</div></>;
