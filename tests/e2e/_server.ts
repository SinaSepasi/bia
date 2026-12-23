/** سرور جدا با پایگاه موقت برای هر فایل آزمون. فقط HTTP؛ پایگاه مستقیم فقط برای ساختن کد دعوت و روشن کردن نشانهٔ اپراتور باز می‌شود. */
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR, atTehran, dayOf, weekdayOf } from '../../shared/rules.ts';
export interface Res { status: number; body: any; text: string }
export type User = Awaited<ReturnType<Awaited<ReturnType<typeof start>>['user']>>;
const freePort = () => new Promise<number>((ok, no) => { const s = createServer(); s.on('error', no).listen(0, '127.0.0.1', () => { const p = (s.address() as any).port; s.close(() => ok(p)); }); });

export async function start() {
  const dir = mkdtempSync(join(tmpdir(), 'bia-e2e-')), port = await freePort(), file = join(dir, 'bia.db');
  const child = spawn(process.execPath, [join(import.meta.dirname, '../../server/main.ts')], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', BIA_TEST: '1', BIA_DATA: dir, BIA_DB: file, BIA_MODEL_URL: '', BIA_MODEL_KEY: '', BIA_MODEL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stderr.on('data', (d) => (log += d)); child.stdout.on('data', (d) => (log += d));
  const base = `http://127.0.0.1:${port}/api/v1`;
  const call = async (method: string, path: string, body?: unknown, token?: string): Promise<Res> => {
    const r = await fetch(base + path, { method, headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(Buffer.isBuffer(body) ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body) });
    const text = await r.text(); let b: any = null; try { b = JSON.parse(text); } catch { /* فایل */ }
    return { status: r.status, body: b, text };
  };
  for (let i = 0; ; i++) { try { if ((await call('GET', '/health')).status === 200) break; } catch { /* هنوز بالا نیامده */ } if (i > 100 || child.exitCode != null) throw new Error('سرور بالا نیامد:\n' + log); await new Promise((r) => setTimeout(r, 100)); }
  const db = new DatabaseSync(file); db.exec('PRAGMA busy_timeout=4000');
  after(async () => { db.close(); const gone = new Promise((r) => child.once('exit', r)); child.kill(); await gone; rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  const now = async (): Promise<number> => (await call('GET', '/health')).body.now;
  const advance = async (seconds: number) => { assert.equal((await call('POST', '/test/advance', { seconds })).status, 200); };
  const code = () => { const c = 'T' + randomBytes(6).toString('hex').toUpperCase().slice(0, 9); db.prepare('INSERT INTO invite_codes(id,code_hash,created_at) VALUES(?,?,0)').run(randomBytes(6).toString('hex'), createHash('sha256').update(c).digest('hex')); return c; };
  const user = async (first_name: string, gender: 'f' | 'm', o: { birth_year?: number; op?: boolean; profile?: Record<string, unknown> } = {}) => {
    const c = code(), r = await call('POST', '/auth/signup', { code: c, first_name, birth_year: o.birth_year ?? 1374, gender, accept_terms: true, profile: { levels: { hike: 3, walk: 3, run: 3 }, answers: [1, 0, 0], ...o.profile } });
    assert.equal(r.status, 200, r.text); const t: string = r.body.token, id: string = r.body.me.id;
    if (o.op) db.prepare('UPDATE users SET is_operator=1 WHERE id=?').run(id);
    return { id, t, code: c, name: first_name, get: (p: string) => call('GET', p, undefined, t), post: (p: string, b: unknown = {}) => call('POST', p, b, t), patch: (p: string, b: unknown) => call('PATCH', p, b, t), put: (p: string, b: unknown = {}) => call('PUT', p, b, t), del: (p: string) => call('DELETE', p, undefined, t) };
  };
  return {
    call, now, advance, code, user, db, guest: { get: (p: string) => call('GET', p), post: (p: string, b: unknown = {}) => call('POST', p, b) },
    /** ساعت سرور را به هشت صبح بعدی تهران می‌برد تا آزمون به ساعت اجرا وابسته نباشد */
    morning: async () => { const n = await now(), t = atTehran(dayOf(n), 8); await advance((t > n ? t : t + DAY) - n + 1); },
    /** روز n روز بعد، ساعت h تهران */
    at: async (n: number, h: number) => atTehran(dayOf((await now()) + n * DAY), h),
    friday: async (h: number) => { const n = await now(); for (let i = 1; ; i++) { const d = dayOf(n + i * DAY); if (weekdayOf(d) === 5) return atTehran(d, h); } },
  };
}
export const input = (starts_at: number, o: Record<string, unknown> = {}) => ({ activity: 'walk', place_id: 'laleh', meet_text: 'کنار آب‌نمای ورودی کارگر', starts_at, ends_at: starts_at + 2 * HOUR, level: 1, distance_km: 4, capacity: 3, safety_ack: true, note: '', needs: [], ...o });
export const hike = (starts_at: number, o: Record<string, unknown> = {}) => input(starts_at, { activity: 'hike', place_id: 'darakeh', distance_km: null, ascent_m: 200, ...o });
export const ok = (r: Res) => { assert.equal(r.status, 200, r.text); return r.body; };
export const fails = (r: Res, ...codes: string[]) => { assert.notEqual(r.status, 200, 'باید رد می‌شد: ' + r.text.slice(0, 300)); if (codes.length) assert.ok(codes.includes(r.body?.error), `انتظار ${codes.join('/')}، رسید ${r.text}`); return r.body; };
export const addPlan = async (u: User, i: Record<string, unknown>): Promise<string> => ok(await u.post('/plans', i)).id;
/** درخواست می‌دهد و شناسهٔ درخواست را برمی‌گرداند */
export const ask = async (u: User, plan: string, text = 'سلام، من هم می‌آیم.'): Promise<string> => { const v = ok(await u.post(`/plans/${plan}/requests`, { text })); assert.ok(v.my_request?.id, JSON.stringify(v)); return v.my_request.id; };
export const join_ = async (u: User, host: User, plan: string) => { const r = await ask(u, plan); ok(await host.post(`/requests/${r}/accept`)); return r; };
export const ids = (r: Res): string[] => (ok(r).items ?? r.body.plans).map((p: any) => p.id);
export const types = async (u: User): Promise<string[]> => ok(await u.get('/me/news')).items.map((x: any) => x.type);
