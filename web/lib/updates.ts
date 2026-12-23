import type { MyPlans, NewsItem, ThreadRow, Updates } from '@shared/contract.ts';
import { api, changed, refreshMe, token, type ApiFail } from './api.ts';
import { cacheDrop, cachePut } from './offline.ts';
import { toast } from '@/ui/index.tsx';
import { newsLine } from '@/features/news/text.ts';

/* برای این‌ها پیام کوتاه نمی‌آید؛ فقط در صفحهٔ خبرهاست */
const QUIET = new Set(['rating_visible', 'media_new', 'request_withdrawn']);
const LOST = new Set(['member_removed', 'membership_closed']);
const here = () => location.pathname.replace(/\/?$/, '/') + location.search;
const onPage = (href: string) => { const [p, q] = href.split('?'), h = here().split('?'); return h[0].endsWith(p) && (!q || q.split('&').every((x) => (h[1] ?? '').split('&').includes(x))); };

async function tell(items: NewsItem[]) {
  if (document.visibilityState !== 'visible') return;
  const n = items.filter((x) => (x.type === 'message' ? !onPage(threadHref(x)) && !onPage('/chats/') : !QUIET.has(x.type) && !onPage(newsLine(x).href) && !onPage('/news/'))).at(-1);
  if (!n) return;
  if (n.type !== 'message') { const l = newsLine(n); return toast(l.note ? `${l.text} ${l.note}` : l.text, l.href); }
  const [k, id] = (n.ref_id ?? '').split(':');
  const row = await api<{ items: ThreadRow[] }>('GET', '/me/threads').then((r) => r.items.find((t) => t.kind === k && t.id === id), () => undefined);
  toast(row ? (k === 'plan' ? `پیام تازه در گروه ${row.title}` : `پیام تازه از ${row.title}`) : 'پیام تازه دارید.', threadHref(n));
}
const threadHref = (n: NewsItem) => { const [k, id] = (n.ref_id ?? '').split(':'); return `/chat/?k=${k}&id=${id}`; };

/** برنامه‌ها و گفت‌وگوهای خود کاربر، حتی اگر بازشان نکرده باشد، برای وقت بی‌اینترنتی روی گوشی می‌آید. only: فقط گفت‌وگوهایی که خبر دارند */
async function saveMine(live: () => boolean, only: Set<string> | null) {
  const get = async <T>(p: string) => { const d = await api<T>('GET', p); if (live()) await cachePut(p, d); return d; };
  try {
    const m = await get<MyPlans>('/me/plans');
    for (const p of [...m.hosting, ...m.joined, ...m.waiting]) if (live()) await cachePut(`/plans/${p.id}`, p);
    const rows = (await get<{ items: ThreadRow[] }>('/me/threads')).items.filter((t) => !only || only.has(`${t.kind}:${t.id}`)).slice(0, 12);
    for (const t of rows) { if (!live()) return; await get(`/${t.kind}s/${t.id}/messages`).catch(() => {}); }
  } catch {}
}

let stopLast: (() => void) | null = null;
/** درخواست باز ۲۵ ثانیه‌ای. با هر خبر changed() صدا زده می‌شود و همهٔ useGetهای باز دوباره می‌گیرند. */
export function startUpdates(): () => void {
  stopLast?.();
  const t = token(); if (!t) return () => {};
  /* شمارهٔ آخرین خبر با بارگذاری دوبارهٔ صفحه می‌ماند تا بین دو بار باز شدن خبری جا نماند */
  const mark = 'bia.last', who = t.slice(-8) + ':', old = sessionStorage.getItem(mark);
  let after = old?.startsWith(who) ? +old.slice(who.length) : -1;
  let run = 0, timer = 0, fails = 0, began = 0, down = false, ctl: AbortController | null = null;
  let dead = false, saver = 0, all = false; const refs = new Set<string>();
  const save = (items: NewsItem[] | null) => {
    if (!items) all = true; else for (const n of items) if (n.type === 'message' && n.ref_id) refs.add(n.ref_id);
    clearTimeout(saver); saver = window.setTimeout(() => { const only = all ? null : new Set(refs); all = false; refs.clear(); void saveMine(() => !dead, only); }, 2500);
  };
  const later = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(loop, ms); };
  async function loop() {
    const my = ++run; clearTimeout(timer); timer = 0; ctl?.abort();
    while (my === run) {
      const c = (ctl = new AbortController()), wait = down || after < 0 ? 0 : 25, cut = setTimeout(() => c.abort(), (wait + 12) * 1000);
      began = Date.now();
      try {
        const u = await api<Updates>('GET', `/updates?after=${after}&wait=${wait}`, undefined, c.signal);
        if (my !== run) return;
        const again = down || after < 0; fails = 0; down = false; after = u.last; sessionStorage.setItem(mark, who + after);
        for (const n of u.items) if (LOST.has(n.type) && n.plan_id) { void cacheDrop(`/plans/${n.plan_id}`); void cacheDrop(`/plans/${n.plan_id}/messages`); }
        if (u.items.length || again) { changed(); save(again ? null : u.items); }
        if (again || u.items.some((n) => n.type !== 'message')) void refreshMe();
        if (u.items.length) void tell(u.items);
        else if (wait && Date.now() - began < 1000) return later(2000);
      } catch (e) {
        if (my !== run) return;
        const f = e as ApiFail; if (f.code === 'unauthorized') return;
        if ((f.code === 'offline' || f.name === 'AbortError') && !down) { down = true; changed(); }
        return later(Math.min(15000, 1000 * 2 ** ++fails));
      } finally { clearTimeout(cut); }
    }
  }
  const online = () => { fails = 0; void loop(); };
  const offline = () => { run++; ctl?.abort(); if (!down) { down = true; changed(); } later(5000); };
  const seen = () => { if (document.visibilityState === 'visible' && (timer || Date.now() - began > 30000)) online(); };
  window.addEventListener('online', online); window.addEventListener('offline', offline); document.addEventListener('visibilitychange', seen);
  void loop(); save(null);
  const stop = () => {
    dead = true; run++; clearTimeout(timer); clearTimeout(saver); ctl?.abort(); if (stopLast === stop) stopLast = null;
    window.removeEventListener('online', online); window.removeEventListener('offline', offline); document.removeEventListener('visibilitychange', seen);
  };
  return (stopLast = stop);
}
