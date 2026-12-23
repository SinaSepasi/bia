/** دعوت همراه به برنامه. دعوت جا نگه نمی‌دارد و رد شدنش به فرستنده گفته نمی‌شود. */
import { all, get, newId, run, tx } from '../core/db.ts';
import { now } from '../core/clock.ts';
import { emit } from '../core/events.ts';
import { Fail, type Route, type UserRow } from '../core/http.ts';
import { areCompanions, blocked, isMember, newsTitle, planRow, visiblePlan } from '../core/access.ts';
import { createRequest, joinByInvite, sweep } from '../core/lifecycle.ts';
import { telIn } from '../../shared/rules.ts';

/** داخل tx. برای برنامهٔ منتشرنشده دعوت ثبت می‌شود ولی خبرش با تأیید اپراتور می‌رود (announceInvites). */
export function invite(planId: string, me: UserRow, to: string) {
  const p = planRow(planId), u = get<UserRow>('SELECT * FROM users WHERE id=? AND closed_at IS NULL', to);
  if (!p || !isMember(planId, me.id) || !u || !areCompanions(me.id, to)) throw new Fail('not_found');
  if (p.cancelled_at || p.ended_at || p.starts_at <= now()) throw new Fail('closed');
  if (p.women_only && u.gender !== 'f') throw new Fail('women_only');
  if (get('SELECT 1 FROM limited WHERE user_id=?', p.host_id)) throw new Fail(p.host_id === me.id ? 'not_allowed_now' : 'not_taking');
  /* عضو است، قبلاً دعوت شده، دعوت را رد کرده یا با برگزارکننده مسدودی دارد: فرستنده فرقی نمی‌بیند */
  if (isMember(planId, to) || blocked(p.host_id, to)) return;
  if (get("SELECT 1 FROM invitations WHERE plan_id=? AND from_id=? AND to_id=? AND status IN('pending','declined')", planId, me.id, to)) return;
  if (get<{ n: number }>("SELECT count(*) n FROM requests WHERE plan_id=? AND status='accepted'", planId)!.n >= p.capacity) throw new Fail('full');
  const id = newId();
  run('INSERT INTO invitations(id,plan_id,from_id,to_id,created_at) VALUES(?,?,?,?,?)', id, planId, me.id, to, now());
  if (p.published_at) emit(to, 'invitation', { plan: planId, ref: id, title: newsTitle(p) });
}
/** انتشار برنامه: خبر دعوت‌هایی که پیش از آن ثبت شده‌اند، هر کدام یک بار */
export function announceInvites(planId: string) {
  const p = planRow(planId)!;
  for (const i of all<{ id: string; to_id: string }>("SELECT id,to_id FROM invitations i WHERE plan_id=? AND status='pending' AND NOT EXISTS(SELECT 1 FROM events e WHERE e.user_id=i.to_id AND e.type='invitation' AND e.ref_id=i.id)", planId))
    emit(i.to_id, 'invitation', { plan: planId, ref: i.id, title: newsTitle(p) });
}

interface Inv { id: string; plan_id: string; from_id: string; to_id: string; status: string }
const mine = (id: string, me: string) => {
  const i = get<Inv>('SELECT * FROM invitations WHERE id=? AND to_id=?', id, me); if (!i) throw new Fail('not_found');
  if (i.status !== 'pending') throw new Fail('not_pending');
  return i;
};
export const routes: Route[] = [
  { method: 'POST', path: '/plans/:id/invitations', auth: 'user', run({ params, body, me }) {
    if (typeof body.user_id !== 'string' || body.user_id === me.id) throw new Fail('bad_input', undefined, 400);
    tx(() => { sweep(); invite(params.id, me, body.user_id); });
  } },
  { method: 'POST', path: '/invitations/:id/accept', auth: 'user', run({ params, body, me }) {
    const text = String(body.text ?? '').trim() || 'با دعوت یکی از همراه‌هایم می‌خواهم بیایم.';
    if (text.length > 400) throw new Fail('bad_input', undefined, 400);
    if (telIn(text)) throw new Fail('phone_in_text');
    return tx(() => {
      sweep();
      const i = mine(params.id, me.id), p = visiblePlan(i.plan_id, me); if (!p) throw new Fail('not_found');
      const active = get<{ id: string; status: string }>("SELECT id,status FROM requests WHERE plan_id=? AND user_id=? AND status IN('pending','accepted')", p.id, me.id);
      const byHost = i.from_id === p.host_id;
      let request_id = active?.id ?? null;
      if (byHost) {
        joinByInvite(p.id, me.id);
      } else if (!active) {
        /* تریگر این را فقط برای via=request می‌سنجد؛ دعوت آزاد فقط مال خود برگزارکننده است */
        if (get("SELECT 1 FROM requests WHERE plan_id=? AND user_id=? AND status IN('rejected','removed')", p.id, me.id)) throw new Fail('refused_before');
        request_id = createRequest(p.id, me.id, text, 'invite');
      }
      run("UPDATE invitations SET status='accepted',decided_at=? WHERE id=?", now(), i.id);
      if (byHost) run("UPDATE invitations SET status='closed',decided_at=? WHERE plan_id=? AND to_id=? AND status='pending'", now(), p.id, me.id);
      emit(i.from_id, 'invitation_accepted', { plan: p.id, ref: i.id, title: newsTitle(p) });
      return { joined: !!isMember(p.id, me.id), request_id };
    });
  } },
  { method: 'POST', path: '/invitations/:id/decline', auth: 'user', run({ params, me }) {
    tx(() => { run("UPDATE invitations SET status='declined',decided_at=? WHERE id=?", now(), mine(params.id, me.id).id); });
  } },
];
