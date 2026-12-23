/** ورود با کد دعوت. از کد و نشانهٔ ورود فقط درهم‌شده‌شان در پایگاه می‌ماند. */
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { get, newId, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { Fail, type Route } from '../core/http.ts';
import { persianYear } from '../core/access.ts';
import { TERMS_VERSION, toEn } from '../../shared/rules.ts';
import type { EnterResult } from '../../shared/contract.ts';
import { cleanName, meOf, profileColumns, saveProfile } from './me.ts';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
/** رقم فارسی، حرف کوچک، فاصله، نیم‌فاصله و خط تیره فرقی ندارد */
export const normCode = (s: unknown) => toEn(String(s ?? '')).toUpperCase().replace(/[^A-Z0-9]/g, '');
/* بدون 0 O 1 I L که با هم اشتباه می‌شوند */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** کد تازه؛ متن کد فقط همین یک بار برمی‌گردد. forUser یعنی کد جایگزین برای حسابی که هست. */
export function makeCode(issuedTo: string | null, forUser: string | null = null): { id: string; code: string } {
  const id = newId(), code = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  run('INSERT INTO invite_codes(id,code_hash,issued_to,user_id,created_at) VALUES(?,?,?,?,?)', id, sha(code), issuedTo, forUser, now());
  return { id, code };
}

const wrong = new Map<string, number[]>();
const WINDOW = 600, TRIES = 10;
const recent = (ip: string) => (wrong.get(ip) ?? []).filter((t) => t > now() - WINDOW);
function codeRow(raw: unknown, ip: string) {
  const list = recent(ip);
  if (list.length >= TRIES) throw new Fail('too_many', { free_at: list[0] + WINDOW });
  const c = get<{ id: string; user_id: string | null }>('SELECT id,user_id FROM invite_codes WHERE code_hash=? AND void_at IS NULL', sha(normCode(raw)));
  if (c) return c;
  if (wrong.size > 5000) for (const k of wrong.keys()) if (!recent(k).length) wrong.delete(k);
  wrong.set(ip, [...list, now()]);
  throw new Fail('bad_code');
}
function open(userId: string, codeId: string) {
  const token = randomBytes(32).toString('base64url');
  run('INSERT INTO sessions(token_hash,user_id,code_id,created_at,last_seen_at) VALUES(?,?,?,?,?)', sha(token), userId, codeId, now(), now());
  return token;
}

export const routes: Route[] = [
  { method: 'POST', path: '/auth/enter', auth: 'any', run({ body, ip }): EnterResult {
    const c = codeRow(body?.code, ip);
    if (!c.user_id) return { needs_signup: true };
    if (get('SELECT 1 FROM users WHERE id=? AND closed_at IS NOT NULL', c.user_id)) throw new Fail('bad_code');
    return { token: tx(() => open(c.user_id!, c.id)), me: meOf(c.user_id) };
  } },
  { method: 'POST', path: '/auth/signup', auth: 'any', run({ body, ip }): EnterResult {
    const c = codeRow(body?.code, ip);
    if (c.user_id) throw new Fail('bad_code');
    if (body.accept_terms !== true) throw new Fail('terms_required');
    const name = cleanName(body.first_name), year = Number(toEn(String(body.birth_year ?? ''))), age = persianYear() - year;
    if (!Number.isInteger(year) || age > 110 || age < 0 || (body.gender !== 'f' && body.gender !== 'm')) throw new Fail('bad_input', undefined, 400);
    if (age < 18) throw new Fail('under_age');
    const { first_name: _, ...profile } = profileColumns(body.profile ?? {});
    return tx(() => {
      const id = newId();
      if (!get('SELECT 1 FROM invite_codes WHERE id=? AND user_id IS NULL AND void_at IS NULL', c.id)) throw new Fail('bad_code');
      run('INSERT INTO users(id,first_name,birth_year,gender,terms_version,terms_at,created_at) VALUES(?,?,?,?,?,?,?)', id, name, year, body.gender, TERMS_VERSION, now(), now());
      saveProfile(id, profile);
      run('UPDATE invite_codes SET user_id=? WHERE id=?', id, c.id);
      return { token: open(id, c.id), me: meOf(id) };
    });
  } },
  { method: 'POST', path: '/auth/logout', auth: 'user', run({ req }) {
    run('DELETE FROM sessions WHERE token_hash=?', sha((req.headers.authorization ?? '').slice(7)));
  } },
];
