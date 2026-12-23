import type { ApiFail } from './api.ts';
import { deadline } from '@shared/format.ts';
/** متن فارسی هر خطای سرور */
export function errorText(e: unknown): string {
  const f = e as ApiFail, d = f.detail ?? {};
  switch (f.code) {
    case 'offline': return 'اینترنت وصل نیست. دوباره امتحان کنید.';
    case 'unauthorized': return 'اول وارد شوید.';
    case 'overlap': return d.plan_title ? `این ساعت با برنامهٔ دیگر شما، «${d.plan_title}»، یکی می‌شود.` : 'این ساعت با برنامهٔ دیگری یکی می‌شود.';
    case 'full': return 'ظرفیت این برنامه پر شد.';
    case 'expired': return 'مهلت این درخواست تمام شده است.';
    case 'refused_before': return 'برای این برنامه دیگر نمی‌توانید درخواست بدهید.';
    case 'weekly_cap': return `این هفته ۱۰ درخواست فرستاده‌اید.${d.free_at ? ` درخواست بعدی از ${deadline(d.free_at)}.` : ''}`;
    case 'message_cap': return 'تا پیش از قبول شدن، هر نفر ۵ پیام می‌فرستد.';
    case 'phone_in_text': return 'شمارهٔ تلفن را از متن بردارید.';
    case 'profile_incomplete': return (d.missing ?? []).includes('level') ? 'اول سطحتان را در این فعالیت مشخص کنید.' : 'اول دست‌کم به یکی از سؤال‌های پروفایل جواب بدهید.';
    case 'below_host_level': return 'سطح شما در این فعالیت از سطح برنامه کمتر است.';
    case 'level_too_low': return 'سطح برنامه از مدت، صعود یا مسافتش کمتر است.';
    case 'event_too_soon': return 'رویداد بیشتر از ۱۰ همراه دست‌کم ۴۸ ساعت پیش از حرکت ثبت می‌شود، چون تیم اول آن را می‌بیند.';
    case 'safety_ack': return 'سه مورد ایمنی را تأیید کنید.';
    case 'not_taking': return 'این برنامه فعلاً درخواست تازه نمی‌گیرد.';
    case 'not_allowed_now': return 'فعلاً نمی‌توانید برنامهٔ تازه بگذارید.';
    case 'read_only': return 'این گفت‌وگو بسته شده است.';
    case 'closed': return 'این برنامه دیگر درخواست نمی‌گیرد.';
    case 'women_only': return 'این برنامه فقط برای خانم‌هاست.';
    case 'below_members': return 'ظرفیت از تعداد همراه‌های فعلی کمتر نمی‌شود.';
    case 'not_pending': return 'این درخواست قبلاً جواب گرفته است.';
    case 'never_met': return 'فقط کسی را که با او رفته‌اید می‌توانید اضافه کنید.';
    case 'not_now': case 'not_pair': return 'الان این کار ممکن نیست.';
    case 'no_show_open': return 'تا روشن شدن نیامدن، امتیاز بسته است.';
    case 'bad_code': return 'این کد درست نیست.';
    case 'under_age': return '«بیا» برای ۱۸ سال به بالاست.';
    case 'too_many': return 'چند دقیقهٔ دیگر دوباره امتحان کنید.';
    case 'not_found': return 'پیدا نشد.';
    case 'bad_input': return 'یکی از موارد درست پر نشده است.';
    default: return 'انجام نشد. دوباره امتحان کنید.';
  }
}
