import type { Answers, Me, ProfileInput } from '@shared/contract.ts';
import { BASE } from '@/lib/api.ts';
/** پروفایلی که پیش از ورود پر شده و روی همین گوشی مانده است */
const KEY = 'bia.profile';
export const readLocal = (): ProfileInput | null => { try { const p = JSON.parse(localStorage.getItem(KEY) || 'null'); return p && typeof p === 'object' && !Array.isArray(p) ? p : null; } catch { return null; } };
export const writeLocal = (p: ProfileInput) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} };
export const dropLocal = () => { try { localStorage.removeItem(KEY); } catch {} };
/** صفحهٔ شروع دیگر خودش باز نشود */
export const markSeen = () => { try { localStorage.setItem('bia.seen', '1'); } catch {} };
const has = (v: unknown) => (Array.isArray(v) ? v.some((x) => x != null) : v && typeof v === 'object' ? Object.keys(v).length > 0 : !!v);
export const isEmpty = (p: ProfileInput | null) => !p || !Object.values(p).some(has);
/** برای درخواست فرستادن، سطح و دست‌کم یک جواب لازم است */
export const isReady = (p: ProfileInput) => has(p.levels) && has(p.answers as Answers);
/** فقط چیزهایی که در حساب خالی است و روی گوشی پر شده */
export const missingFrom = (me: Me, p: ProfileInput): ProfileInput => Object.fromEntries((['levels', 'free_days', 'places', 'answers', 'interests', 'job', 'neighborhood'] as const).filter((k) => has(p[k]) && !has(me[k])).map((k) => [k, p[k]]));
/** نشانی برگشت؛ فقط صفحه‌های خود اپ */
export const safeNext = (n: string | null) => { if (!n) return null; if (BASE && n.startsWith(BASE + '/')) n = n.slice(BASE.length); return /^\/(?![/\\])/.test(n) && !/[\\\u0000-\u001f]/.test(n) && !/^\/(login|welcome)(\/|$)/.test(n) ? n : null; };
/** روزهای هفته از شنبه */
export const WEEK = [6, 0, 1, 2, 3, 4, 5];
export const satFirst = (d: number[]) => WEEK.filter((x) => d.includes(x));
/** عکس را در مرورگر کوچک می‌کند: ضلع بلند تا ۱۶۰۰ پیکسل، JPEG */
export async function shrink(file: File, max = 1600): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/jpeg', 0.86));
  } finally { URL.revokeObjectURL(url); }
}
