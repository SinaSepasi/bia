/** پروفایل خودم */
import { get, run, tx } from '../core/db.ts';
import { Fail, type Route, type UserRow } from '../core/http.ts';
import { personFull } from '../core/access.ts';
import { INTERESTS, QUESTIONS, telIn } from '../../shared/rules.ts';
import { PLACES } from '../../shared/places.ts';
import type { Me } from '../../shared/contract.ts';
import { removeMedia, saveImage } from './media.ts';

export function meOf(id: string): Me {
  const u = get<UserRow>('SELECT * FROM users WHERE id=?', id)!;
  return { ...personFull(id, u), gender: u.gender, birth_year: u.birth_year, is_operator: !!u.is_operator, limited: !!get('SELECT 1 FROM limited WHERE user_id=?', id),
    unseen_news: get<{ n: number }>('SELECT count(*) n FROM events WHERE user_id=? AND id>?', id, u.news_seen_id)!.n, terms_version: u.terms_version };
}

const bad = (field: string): never => { throw new Fail('bad_input', { field }, 400); };
const text = (v: unknown, field: string, min: number, max: number): string => {
  if (typeof v !== 'string') return bad(field);
  const s = v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>]/g, ' ').replace(/ +/g, ' ').trim();
  if (s.length < min || s.length > max) return bad(field);
  if (telIn(s)) throw new Fail('phone_in_text', { field });
  return s;
};
export const cleanName = (v: unknown) => text(v, 'first_name', 2, 24);
const list = <T>(v: unknown, field: string, ok: (x: any) => boolean): T[] => (Array.isArray(v) && v.length <= 50 && v.every(ok) ? [...new Set(v)] as T[] : bad(field));

/** ورودی پروفایل را می‌سنجد و ستون‌های آمادهٔ نوشتن می‌دهد؛ فقط چیزهایی که آمده‌اند */
export function profileColumns(b: any): Record<string, string | null> {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return bad('profile');
  if ('birth_year' in b || 'gender' in b) throw new Fail('fixed_field');
  const o: Record<string, string | null> = {};
  if (b.first_name !== undefined) o.first_name = cleanName(b.first_name);
  for (const k of ['job', 'neighborhood'] as const) if (b[k] !== undefined) o[k] = b[k] === null || b[k] === '' ? null : text(b[k], k, 1, 40);
  if (b.levels !== undefined) {
    if (!b.levels || typeof b.levels !== 'object' || Array.isArray(b.levels)) bad('levels');
    const e = Object.entries(b.levels).filter(([, v]) => v != null);
    if (!e.every(([k, v]) => ['hike', 'walk', 'run'].includes(k) && [1, 2, 3].includes(v as number))) bad('levels');
    o.levels = JSON.stringify(Object.fromEntries(e));
  }
  if (b.free_days !== undefined) o.free_days = JSON.stringify(list<number>(b.free_days, 'free_days', (x) => Number.isInteger(x) && x >= 0 && x <= 6).sort());
  if (b.places !== undefined) o.places = JSON.stringify(list(b.places, 'places', (x) => PLACES.some((p) => p.id === x)));
  if (b.interests !== undefined) o.interests = JSON.stringify(list(b.interests, 'interests', (x) => INTERESTS.includes(x)));
  if (b.answers !== undefined) {
    const a = b.answers;
    if (!Array.isArray(a) || a.length !== QUESTIONS.length || !a.every((x, i) => x === null || (Number.isInteger(x) && x >= 0 && x < QUESTIONS[i].a.length))) bad('answers');
    o.answers = JSON.stringify(a);
  }
  return o;
}
/** نام ستون‌ها فقط از profileColumns می‌آید */
export function saveProfile(id: string, o: Record<string, string | null>) {
  const k = Object.keys(o); if (k.length) run(`UPDATE users SET ${k.map((x) => x + '=?').join(',')} WHERE id=?`, ...Object.values(o), id);
}
export function setPhoto(id: string, photo: string | null, by = id) {
  const old = get<{ photo_id: string | null }>('SELECT photo_id FROM users WHERE id=?', id)?.photo_id;
  run('UPDATE users SET photo_id=? WHERE id=?', photo, id);
  if (old) removeMedia(old, by);
}

export const routes: Route[] = [
  { method: 'GET', path: '/me', auth: 'user', run: ({ me }) => meOf(me.id) },
  { method: 'PATCH', path: '/me', auth: 'user', run({ me, body }) { const o = profileColumns(body); tx(() => saveProfile(me.id, o)); return meOf(me.id); } },
  { method: 'PUT', path: '/me/photo', auth: 'user', raw: true, async run({ me, raw }) {
    if (!raw.length) bad('photo');
    const id = await saveImage(raw, { owner: me.id, plan: null, kind: 'profile' });
    tx(() => setPhoto(me.id, id)); return meOf(me.id);
  } },
  { method: 'DELETE', path: '/me/photo', auth: 'user', run({ me }) { tx(() => setPhoto(me.id, null)); return meOf(me.id); } },
];
