import { Fail, type Ctx, type Route } from '../core/http.ts';
import { all, run, tx } from '../core/db.ts';
import { lastEvent, waitFor } from '../core/events.ts';
import type { NewsItem, Updates } from '../../shared/contract.ts';

const item = (e: any, seenId: number): NewsItem => ({ id: e.id, type: e.type, plan_id: e.plan_id, ref_id: e.ref_id, title: e.title, at: e.created_at, seen: e.id <= seenId });

async function updates(c: Ctx): Promise<Updates | undefined> {
  const after = Number(c.query.get('after') ?? -1), wait = Math.min(25, Math.max(0, Number(c.query.get('wait') ?? 0) || 0));
  if (!Number.isSafeInteger(after)) throw new Fail('bad_input');
  const last = lastEvent(c.me.id);
  /* شمارهٔ جلوتر از سرور یعنی پایگاه داده عوض شده؛ گوشی از آخرین شمارهٔ واقعی ادامه می‌دهد */
  if (after < 0 || after > last) return { last, items: [] };
  const fresh = () => all('SELECT * FROM events WHERE user_id=? AND id>? ORDER BY id LIMIT 200', c.me.id, after);
  let rows = fresh();
  if (!rows.length && wait) {
    await waitFor(c.me.id, wait * 1000, (f) => c.res.once('close', f));
    if (c.res.destroyed) return;
    rows = fresh();
  }
  return { last: rows.at(-1)?.id ?? after, items: rows.map((e) => item(e, c.me.news_seen_id)) };
}
export const routes: Route[] = [
  { method: 'GET', path: '/updates', auth: 'user', run: updates },
  { method: 'GET', path: '/me/news', auth: 'user', run: (c) => ({ items: all("SELECT * FROM events WHERE user_id=? AND type<>'message' ORDER BY id DESC LIMIT 100", c.me.id).map((e) => item(e, c.me.news_seen_id)) }) },
  { method: 'POST', path: '/me/news/seen', auth: 'user', run: (c) => {
    const last = c.body?.last; if (!Number.isSafeInteger(last)) throw new Fail('bad_input');
    tx(() => run('UPDATE users SET news_seen_id=max(news_seen_id,min(?,?)) WHERE id=?', last, lastEvent(c.me.id), c.me.id));
  } },
];
