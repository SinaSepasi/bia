import type { EventType, NewsItem } from '@shared/contract.ts';
import type { IconName } from '@/ui/index.tsx';
type To = 'plan' | 'plans' | 'rate' | 'chat' | 'companions' | 'me' | 'safety' | 'terms';
/* title برای خبرهای همراه، نام آن فرد است و برای بقیه، عنوان برنامه */
const T: Record<Exclude<EventType, 'message'>, [IconName, string | ((name: string) => string), To]> = {
  request_new: ['usf', 'درخواست تازه‌ای برای برنامهٔ شما رسید.', 'plan'],
  request_reminder: ['clock', 'یک درخواست هنوز منتظر جواب شماست.', 'plan'],
  request_accepted: ['ok', 'درخواست شما قبول شد. ساعت و محل قرار را ببینید.', 'plan'],
  request_rejected: ['x', 'درخواست شما پذیرفته نشد.', 'plan'],
  request_expired: ['clock', 'درخواست شما در مهلتش جواب نگرفت و باطل شد.', 'plan'],
  request_full: ['group', 'ظرفیت برنامه پر شد و درخواست شما بسته شد.', 'plan'],
  request_time_conflict: ['clock', 'ساعت برنامه عوض شد و با برنامهٔ دیگر شما یکی شد. درخواستتان بسته شد.', 'plan'],
  request_withdrawn: ['back', 'یک درخواست برای برنامهٔ شما پس گرفته شد.', 'plan'],
  request_closed: ['x', 'درخواست شما بسته شد.', 'plans'],
  plan_changed: ['clock', 'برنامه تغییر کرد. ساعت و محل تازه را ببینید.', 'plan'],
  plan_cancelled: ['x', 'برنامه لغو شد.', 'plan'],
  member_left: ['back', 'یکی از همراه‌ها انصراف داد و یک جا خالی شد.', 'plan'],
  member_removed: ['x', 'برگزارکننده شما را از این برنامه کنار گذاشت.', 'plans'],
  member_joined: ['group', 'همراه تازه‌ای به برنامهٔ شما اضافه شد.', 'plan'],
  time_choice: ['clock', 'ساعت این برنامه با برنامهٔ دیگر شما یکی شد. یکی را انتخاب کنید.', 'plan'],
  plan_end_reminder: ['flag', 'اگر برگشته‌اید، پایان برنامه را ثبت کنید.', 'plan'],
  plan_ended: ['flag', 'برنامه تمام شد.', 'plan'],
  plan_auto_closed: ['clock', 'این رویداد تا ساعت حرکت تأیید نشد و بسته شد.', 'plan'],
  membership_closed: ['x', 'همراهی شما در این برنامه بسته شد.', 'plans'],
  event_approved: ['ok', 'رویداد شما تأیید شد و روی نقشه آمد.', 'plan'],
  event_returned: ['flag', 'رویداد شما برای اصلاح برگشت. دلیلش را ببینید.', 'plan'],
  invitation: ['plus', 'به یک برنامه دعوت شده‌اید.', 'plan'],
  invitation_accepted: ['ok', 'دعوت شما قبول شد.', 'plan'],
  companion_request: ['group', (n) => `${n} می‌خواهد همراه شما باشد.`, 'companions'],
  companion_accepted: ['group', (n) => `${n} حالا در همراه‌های شماست.`, 'companions'],
  no_show_filed: ['flag', 'برای این برنامه، نیامدن سر قرار ثبت شد.', 'plan'],
  no_show_result: ['flag', 'نتیجهٔ ثبت نیامدن سر قرار معلوم شد.', 'plan'],
  rating_open: ['star', 'برنامه تمام شد. به همراه‌هایتان امتیاز بدهید.', 'rate'],
  rating_visible: ['star', 'امتیاز تازه‌ای برای شما دیده می‌شود.', 'me'],
  chat_purge_notice: ['chat', 'گفت‌وگوی گروه سه روز دیگر پاک می‌شود. هر کس را می‌خواهید به همراه‌هایتان اضافه کنید.', 'chat'],
  media_new: ['trek', 'عکس یا استوری تازه‌ای در برنامه گذاشته شد.', 'plan'],
  report_result: ['shield', 'به گزارش شما رسیدگی شد. نتیجه را ببینید.', 'safety'],
  operator_notice: ['shield', 'از تیم «بیا» یک تذکر دارید. قواعد را بخوانید.', 'terms'],
  report_notice: ['shield', 'گزارشی دربارهٔ یکی از افراد این برنامه در حال بررسی است.', 'plan'],
};
const byName = (t: EventType) => t === 'companion_request' || t === 'companion_accepted';
/** جمله، آیکون و نشانی هر خبر. note عنوان برنامه است */
export function newsLine(n: NewsItem): { icon: IconName; text: string; note: string | null; href: string } {
  const row = T[n.type as keyof typeof T];
  if (!row) return { icon: 'chat', text: 'خبر تازه‌ای دارید.', note: n.title, href: '/plans/' };
  const [icon, t, to] = row, p = n.plan_id;
  const href = to === 'plan' ? (p ? `/plan/?id=${p}` : '/plans/') : to === 'rate' ? (p ? `/rate/?id=${p}` : '/plans/') : to === 'chat' ? (p ? `/chat/?k=plan&id=${p}` : '/chats/') : `/${to}/`;
  return { icon, text: typeof t === 'string' ? t : t(n.title || 'یک نفر'), note: byName(n.type) ? null : n.title, href };
}
