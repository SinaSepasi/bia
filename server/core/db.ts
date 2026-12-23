import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
export const DATA = process.env.BIA_DATA || join(import.meta.dirname, '../data');
mkdirSync(join(DATA, 'media'), { recursive: true });
export const db = new DatabaseSync(process.env.BIA_DB || join(DATA, 'bia.db'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;');
if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='users'").get()) db.exec(readFileSync(join(import.meta.dirname, '../schema.sql'), 'utf8'));
db.exec('CREATE TABLE IF NOT EXISTS thread_seen(user_id TEXT NOT NULL, thread TEXT NOT NULL, last_id INTEGER NOT NULL, PRIMARY KEY(user_id,thread));');
const cache = new Map<string, ReturnType<typeof db.prepare>>();
const st = (sql: string) => { let s = cache.get(sql); if (!s) cache.set(sql, (s = db.prepare(sql))); return s; };
export const get = <T = any>(sql: string, ...a: any[]) => st(sql).get(...a) as T | undefined;
export const all = <T = any>(sql: string, ...a: any[]) => st(sql).all(...a) as T[];
export const run = (sql: string, ...a: any[]) => st(sql).run(...a);
export const newId = () => randomBytes(9).toString('base64url');
let depth = 0;
/** هر نوشتن داخل tx است. تو در تو امن است: فقط بیرونی‌ترین تراکنش واقعی است. */
export function tx<T>(fn: () => T): T {
  if (depth) return fn();
  db.exec('BEGIN IMMEDIATE'); depth++;
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { depth--; }
}
