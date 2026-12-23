'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { asset } from '@/lib/api.ts';
import { Btn, LinkBtn, Logo } from '@/ui/index.tsx';
import { markSeen } from './profile.ts';
/* عکس‌های پهن؛ بقیه مربع‌اند */
const WIDE = [11, 12, 15, 21, 23, 25, 31, 33, 36], SEC = [52, 64, 44];
export function Welcome() {
  const r = useRouter();
  return <div className="wel">
    <div className="rws" aria-hidden="true">{[1, 2, 3].map((row) => <div key={row} className={'rw' + (row === 2 ? ' r' : '')} style={{ '--t': SEC[row - 1] + 's' } as React.CSSProperties}>
      {[0, 1].flatMap((x) => [1, 2, 3, 4, 5, 6].map((k) => { const n = row * 10 + k; return <i key={x + '-' + k} className={WIDE.includes(n) ? 'w' : ''} style={{ backgroundImage: `url(${asset(`/img/welcome/${n}.jpg`)})` }} />; }))}</div>)}</div>
    <div className="tx"><b className="wn"><Logo />بیا</b><h1>همراهِ مسیر بعدی‌تان<br />را پیدا کنید</h1>
      <p>برای کوه، پیاده‌روی و دویدن در تهران؛ با کسی که زمان، مسیر و حال‌وهوایش به شما می‌خورد.</p>
      <LinkBtn href="/setup/">شروع</LinkBtn>
      <Btn k="sec" style={{ marginTop: 10 }} onClick={() => { markSeen(); r.replace('/'); }}>دیدن برنامه‌ها روی نقشه</Btn>
      <Link className="lk" href="/login/" style={{ display: 'flex', justifyContent: 'center', margin: '6px 0 -10px' }}>کد دعوت دارم</Link></div>
  </div>;
}
