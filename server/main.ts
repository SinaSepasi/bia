import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { all, get, run } from './core/db.ts';
import { advance, now } from './core/clock.ts';
import { Fail, type Ctx, type Route, type UserRow } from './core/http.ts';
import { site } from './core/site.ts';
import * as jp from './jobs/plans.ts'; import * as jc from './jobs/chat.ts'; import * as ja from './jobs/after.ts';
const names = ['auth', 'me', 'media', 'plans', 'requests', 'messages', 'updates', 'ratings', 'noshows', 'companions', 'invitations', 'users', 'blocks', 'reports', 'operator', 'search'];
const routes: (Route & { re: RegExp; keys: string[] })[] = [];
for (const n of names) for (const r of (await import(`./modules/${n}.ts`)).routes as Route[]) {
  const keys: string[] = []; const re = new RegExp('^' + r.path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$'); routes.push({ ...r, re, keys });
}
/* نشانی ثابت پیش از نشانی پارامتردار سنجیده می‌شود */
routes.sort((a, b) => a.keys.length - b.keys.length);
const tick = () => { for (const [n, j] of [['plans', jp], ['chat', jc], ['after', ja]] as const) try { j.tick(now()); } catch (e) { console.error('job', n, e); } };
const TEST = process.env.BIA_TEST === '1', PORT = +(process.env.PORT || 4100);
const known = /\b(overlap|full|expired|refused_before|weekly_cap|message_cap|not_taking|not_allowed_now|read_only|closed|women_only|fixed_field|below_members|not_pending|never_met|not_now|not_pair|no_show_open|not_found)\b/;
createServer(async (req, res) => {
  const send = (status: number, body: unknown) => { if (res.headersSent) return; const b = JSON.stringify(body ?? {}); res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(b); };
  res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-headers', 'authorization,content-type'); res.setHeader('access-control-allow-methods', 'GET,POST,PUT,PATCH,DELETE');
  res.setHeader('x-content-type-options', 'nosniff');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-max-age': '600' }); return void res.end(); }
  try {
    const u = new URL(req.url || '/', 'http://x'), path = u.pathname.replace(/^\/api\/v1/, '');
    if ((req.method === 'GET' || req.method === 'HEAD') && !u.pathname.startsWith('/api/') && site(u.pathname, res)) return;
    if (path === '/health') return send(200, { ok: true, now: now() });
    const chunks: Buffer[] = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > 9e6) throw new Fail('bad_input', { why: 'size' }, 413); chunks.push(c); }
    const raw = Buffer.concat(chunks);
    if (TEST && path === '/test/advance') { advance(JSON.parse(raw.toString()).seconds); tick(); return send(200, { now: now() }); }
    if (TEST && path === '/test/tick') { tick(); return send(200, { now: now() }); }
    const m = routes.find((r) => r.method === req.method && r.re.test(path)); if (!m) throw new Fail('not_found');
    const t = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
    let user: UserRow | null = null;
    if (t) {
      const h = createHash('sha256').update(t).digest('hex');
      user = get<UserRow>('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id JOIN invite_codes c ON c.id=s.code_id WHERE s.token_hash=? AND c.void_at IS NULL AND u.closed_at IS NULL', h) ?? null;
      if (!user) throw new Fail('unauthorized');
    }
    if (m.auth !== 'any' && !user) throw new Fail('unauthorized');
    if (m.auth === 'op' && !user!.is_operator) throw new Fail('not_found');
    let body: any = {}; if (!m.raw && raw.length) try { body = JSON.parse(raw.toString('utf8')); } catch { throw new Fail('bad_input', undefined, 400); }
    const got = m.re.exec(path)!;
    const c = { req, res, raw, body, user, me: user!, query: u.searchParams, ip: String(req.headers['x-real-ip'] || req.socket.remoteAddress), params: Object.fromEntries(m.keys.map((k, i) => [k, decodeURIComponent(got[i + 1])])) } as Ctx;
    const out = await m.run(c); if (out !== undefined) send(200, out); else if (!res.headersSent && !res.writableEnded) send(200, { ok: true });
  } catch (e: any) {
    if (e instanceof Fail) return send(e.status, { error: e.code, detail: e.detail });
    const k = e?.code === 'ERR_SQLITE_ERROR' && known.exec(e.message)?.[1]; if (k) return send(k === 'not_found' ? 404 : 409, { error: k });
    if (/CHECK constraint/.test(e?.message || '')) return send(400, { error: 'bad_input' });
    console.error(req.method, req.url?.split('?')[0], e); send(500, { error: 'server' });
  }
}).listen(PORT, process.env.HOST || '127.0.0.1', () => console.log('bia server', PORT, TEST ? 'test' : '', all('SELECT count(*) n FROM users')[0]));
setInterval(tick, 60_000).unref(); tick(); void run;
