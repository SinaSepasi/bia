/** عکس و استوری. هر تصویر پیش از ذخیره دوباره ساخته می‌شود تا مکان و مشخصات دوربین در آن نماند. */
import sharp from 'sharp';
import { createReadStream, unlinkSync } from 'node:fs';
import { stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DATA, all, get, newId, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { emit } from '../core/events.ts';
import { Fail, type Route, type UserRow } from '../core/http.ts';
import { blocked, checkFile, fileUrl, isMember, memberIds, mini, newsTitle, planRow, titleOf, visiblePlan } from '../core/access.ts';
import { DAY } from '../../shared/rules.ts';
import type { MediaView } from '../../shared/contract.ts';

const FORMATS = ['jpeg', 'png', 'webp', 'heif', 'gif'];
const pathOf = (file: string) => join(DATA, 'media', file);
const unlink = (file: string) => { try { unlinkSync(pathOf(file)); } catch { /* از قبل پاک شده */ } };

export async function saveImage(buf: Buffer, o: { owner: string; plan: string | null; kind: 'profile' | 'route' | 'photo' | 'story'; audience?: 'members' | 'all' | null }): Promise<string> {
  let out: Buffer;
  try {
    const img = sharp(buf, { limitInputPixels: 2e8 });
    if (!FORMATS.includes((await img.metadata()).format ?? '')) throw new Error('format');
    /* sharp بدون withMetadata هیچ فراداده‌ای در خروجی نمی‌گذارد */
    out = await img.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer();
  } catch { throw new Fail('bad_input', { why: 'image' }, 400); }
  const id = newId(), file = id + '.jpg';
  await writeFile(pathOf(file), out);
  try { run('INSERT INTO media(id,owner_id,plan_id,kind,audience,file,created_at) VALUES(?,?,?,?,?,?,?)', id, o.owner, o.plan, o.kind, o.audience ?? null, file, now()); }
  catch (e) { unlink(file); throw e; }
  return id;
}

/** برداشتن: ردیف علامت می‌خورد و خود فایل پاک می‌شود */
export function removeMedia(id: string, by: string) {
  const m = get<{ file: string }>('SELECT file FROM media WHERE id=? AND removed_at IS NULL', id); if (!m) return;
  run('UPDATE media SET removed_at=?,removed_by=? WHERE id=?', now(), by, id); unlink(m.file);
}

interface Win { id: string; owner_id: string; plan_id: string; kind: 'photo' | 'story'; audience: 'members' | 'all'; women_only: number; members_from: number; members_until: number | null; all_from: number | null; all_until: number | null }
/** حاضر: عضوی که نیامدنش تأیید نشده */
const present = (plan: string, user: string) => !!isMember(plan, user) && !get("SELECT 1 FROM no_shows WHERE plan_id=? AND absent_id=? AND status='confirmed'", plan, user);

/** تنها جای تصمیم دربارهٔ دیده شدن عکس و استوری */
function view(m: Win, viewer: UserRow | null, asMember = true): MediaView | null {
  if (m.women_only && viewer?.gender !== 'f') return null;
  if (m.kind === 'story' && !viewer) return null;
  if (viewer && viewer.id !== m.owner_id && blocked(viewer.id, m.owner_id)) return null;
  const t = now(), role = viewer ? isMember(m.plan_id, viewer.id) : null;
  let at: number, until: number | null;
  if (asMember && role && m.members_from <= t && (m.members_until == null || t < m.members_until)) { at = m.members_from; until = m.members_until; }
  else if (m.all_from != null && m.all_from <= t && (m.all_until == null || t < m.all_until)) { at = m.all_from; until = m.all_until; }
  else return null;
  const p = visiblePlan(m.plan_id, viewer); if (!p) return null;
  return { id: m.id, kind: m.kind, url: fileUrl(m.id), owner: mini(m.owner_id, viewer), plan_id: m.plan_id, plan_title: titleOf(p), audience: m.audience, at, until,
    can_remove: !!viewer && (viewer.id === m.owner_id || present(m.plan_id, viewer.id)) };
}
const views = (rows: Win[], viewer: UserRow | null, asMember = true) => rows.map((m) => view(m, viewer, asMember)).filter((x): x is MediaView => !!x);
/** استوری‌های «همه»ی یک نفر، برای پروفایلش */
export const storiesOf = (owner: string, viewer: UserRow | null) => views(all<Win>("SELECT * FROM media_window WHERE owner_id=? AND kind='story' AND audience='all' ORDER BY created_at DESC", owner), viewer, false);

export const routes: Route[] = [
  { method: 'GET', path: '/files/:id', auth: 'any', async run({ params, query, res }) {
    if (!checkFile(params.id, query.get('exp') ?? '', query.get('sig') ?? '')) throw new Fail('not_found');
    const m = get<{ file: string }>('SELECT file FROM media WHERE id=? AND removed_at IS NULL', params.id); if (!m) throw new Fail('not_found');
    const s = await stat(pathOf(m.file)).catch(() => null); if (!s) throw new Fail('not_found');
    const left = Math.max(0, Math.min(3600, Number(query.get('exp')) - now())) || 0;
    res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': s.size, 'cache-control': `private, max-age=${left}` });
    createReadStream(pathOf(m.file)).on('error', () => res.destroy()).pipe(res);
  } },
  { method: 'POST', path: '/plans/:id/media', auth: 'user', raw: true, async run({ params, query, raw, me }) {
    const kind = query.get('kind'), audience = query.get('audience') ?? 'members';
    if ((kind !== 'photo' && kind !== 'story') || (audience !== 'members' && audience !== 'all') || !raw.length) throw new Fail('bad_input', undefined, 400);
    const check = () => {
      const p = planRow(params.id); if (!p || !isMember(p.id, me.id)) throw new Fail('not_found');
      const t = now(); if (!p.published_at || p.cancelled_at || t < p.starts_at || (p.ended_at && t > p.ended_at + 3 * DAY)) throw new Fail('not_now');
      return p;
    };
    const p = check(), id = await saveImage(raw, { owner: me.id, plan: p.id, kind, audience });
    try { check(); } catch (e) { removeMedia(id, me.id); throw e; }
    tx(() => { for (const u of memberIds(p.id)) if (u !== me.id && !blocked(u, me.id)) emit(u, 'media_new', { plan: p.id, ref: id, title: newsTitle(p) }); });
    return view(get<Win>('SELECT * FROM media_window WHERE id=?', id)!, me) ?? { id };
  } },
  { method: 'GET', path: '/plans/:id/media', auth: 'any', run({ params, user }) {
    if (!visiblePlan(params.id, user)) throw new Fail('not_found');
    return { items: views(all<Win>('SELECT * FROM media_window WHERE plan_id=? ORDER BY created_at DESC', params.id), user) };
  } },
  { method: 'GET', path: '/stories', auth: 'user', run: ({ me }) => ({
    items: views(all<Win>("SELECT * FROM media_window WHERE kind='story' AND audience='all' AND all_from<=? AND all_until>? ORDER BY all_from DESC LIMIT 100", now(), now()), me, false) }) },
  { method: 'DELETE', path: '/media/:id', auth: 'user', run({ params, me }) {
    tx(() => {
      const m = get<{ owner_id: string; plan_id: string }>("SELECT owner_id,plan_id FROM media WHERE id=? AND removed_at IS NULL AND kind<>'profile'", params.id);
      if (!m || (m.owner_id !== me.id && !present(m.plan_id, me.id))) throw new Fail('not_found');
      removeMedia(params.id, me.id);
    });
  } },
];
