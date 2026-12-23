/** قرارداد مشترک سرور و صفحه‌ها. فقط نوع‌ها؛ فقط صاحب پایه عوضش می‌کند. همهٔ زمان‌ها ثانیهٔ UTC‌اند. */
export type Id = string;
export type Activity = 'hike' | 'walk' | 'run';
export type DayPart = 'dawn' | 'morning' | 'noon' | 'evening' | 'night';
export type Level = 1 | 2 | 3;
export type Gender = 'f' | 'm';
/** پاسخ سه سؤال: اندیس جواب یا null */
export type Answers = [number | null, number | null, number | null];
export type ErrorCode =
  | 'unauthorized' | 'forbidden' | 'not_found' | 'bad_input' | 'too_many' | 'server'
  | 'bad_code' | 'needs_signup' | 'under_age' | 'terms_required'
  | 'overlap' | 'full' | 'expired' | 'refused_before' | 'weekly_cap' | 'message_cap' | 'phone_in_text'
  | 'profile_incomplete' | 'below_host_level' | 'level_too_low' | 'event_too_soon' | 'safety_ack'
  | 'not_taking' | 'not_allowed_now' | 'read_only' | 'closed' | 'women_only' | 'fixed_field'
  | 'below_members' | 'not_pending' | 'never_met' | 'not_now' | 'not_pair' | 'no_show_open';
/** بدنهٔ هر جواب ناموفق. detail: مثلاً {plan_title} برای overlap، {free_at} برای weekly_cap، {missing:['level'|'answers']} برای profile_incomplete، {min_level} برای level_too_low */
export interface ApiError { error: ErrorCode; detail?: Record<string, unknown> }

export interface PersonMini { id: Id; name: string; photo: string | null }
/** ستون اول جدول ۵.۲.۱: چیزی که همه پیش از قبول شدن می‌بینند */
export interface PersonPublic extends PersonMini {
  rating: number | null; rating_count: number; plans_count: number; hosted_count: number;
  attended: number; attended_of: number;
  levels: Partial<Record<Activity, Level>>; answers: Answers; interests: string[];
  /** بازهٔ پنج‌ساله مثل «۳۰ تا ۳۴» */ age_range: string | null;
  comments: { stars: number; text: string; plan_title: string; at: number; by: string | null }[];
  /** نقطه‌های مشترک با بیننده، جملهٔ آماده */ common: string[];
}
/** ستون دوم: بعد از قبول شدن */
export interface PersonFull extends PersonPublic { age: number | null; job: string | null; neighborhood: string | null; free_days: number[]; places: string[] }
export interface UserView {
  person: PersonPublic | PersonFull; full: boolean;
  companion: 'none' | 'can_add' | 'sent' | 'received' | 'yes'; companion_id: Id | null;
  can_report: boolean; blocked: boolean; stories: MediaView[];
}
export interface Me extends PersonFull {
  gender: Gender; birth_year: number; is_operator: boolean; limited: boolean;
  unseen_news: number; terms_version: string;
}
export interface ProfileInput {
  first_name?: string; job?: string | null; neighborhood?: string | null;
  levels?: Partial<Record<Activity, Level>>; free_days?: number[] /* 0=یکشنبه … 5=جمعه 6=شنبه */;
  places?: string[]; answers?: Answers; interests?: string[];
}
export interface EnterResult { token?: string; me?: Me; needs_signup?: true }
export interface SignupInput { code: string; first_name: string; birth_year: number /* شمسی */; gender: Gender; accept_terms: true; profile: ProfileInput }

export type PlanState = 'waiting_review' | 'returned' | 'open' | 'full' | 'running' | 'ended' | 'cancelled';
export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'removed' | 'withdrawn' | 'left' | 'expired' | 'full' | 'blocked' | 'time_conflict' | 'closed';
export interface CostShare { total: number; now: number; now_exact: boolean; full: number; full_exact: boolean } /* هزار تومان */
/** چیزی که همه می‌بینند؛ هیچ‌وقت ساعت و محل قرار ندارد */
export interface PlanCard {
  id: Id; title: string; activity: Activity; place_id: string;
  /** روز تهران YYYY-MM-DD */ day: string; part: DayPart; level: Level;
  ascent_m: number | null; distance_km: number | null;
  cancel_reason?: CancelReason | null;
  capacity: number; left: number; companions_count: number; is_event: boolean; auto_accept: boolean;
  women_only: boolean; shared_cost: number; state: PlanState;
  host: PersonPublic; common: string[];
}
export interface PlanView extends PlanCard {
  role: 'guest' | 'applicant' | 'companion' | 'host';
  needs: string[]; note: string; route_photos: string[]; cost: CostShare | null;
  companion_initials: string[]; blocked_person_here: boolean;
  my_request: MyRequest | null; can_request: boolean; cannot_reason: ApiError | null;
  level_warning: boolean; not_taking: boolean; report_notice: boolean;
  invitation: InvitationView | null;
  /** فقط برای همراه و برگزارکننده */
  private: null | {
    starts_at: number; ends_at: number; meet_text: string; host: PersonFull; companions: PersonMini[];
    chat_open: boolean; time_conflict: null | { other_plan_id: Id; other_title: string; decide_by: number };
    can_media: boolean; can_rate: boolean; can_no_show: boolean; my_no_show: null | { id: Id; status: 'open' | 'confirmed' | 'denied'; answer_by: number };
    /** نیامدن‌هایی که خود بیننده ثبت کرده است */ filed_no_shows: { user_id: Id; status: 'open' | 'confirmed' | 'denied' }[];
  };
  /** فقط برگزارکننده */
  hosting: null | { requests: RequestForHost[]; wanted_capacity: number | null; review_note: string | null; can_end: boolean };
}
export interface MyRequest { id: Id; status: RequestStatus; created_at: number; expires_at: number }
export interface RequestForHost { id: Id; status: RequestStatus; created_at: number; expires_at: number; user: PersonFull; first_message: string; unread: number }
export interface PlanInput {
  activity: Activity; place_id: string; meet_text: string; starts_at: number; ends_at: number; level: Level;
  ascent_m?: number | null; distance_km?: number | null; capacity: number; auto_accept?: boolean; women_only?: boolean;
  shared_cost?: number; needs?: string[]; note?: string; safety_ack?: boolean; invite_ids?: Id[];
}
export type PlanPatch = Partial<Omit<PlanInput, 'activity' | 'place_id' | 'women_only' | 'invite_ids'>>;
export type CancelReason = 'weather' | 'cannot_come' | 'too_few';
export interface MyPlans { hosting: (PlanView)[]; joined: PlanView[]; waiting: PlanView[]; invitations: InvitationView[]; past: PlanView[] }
export interface InvitationView { id: Id; plan: PlanCard; from: PersonMini; status: 'pending' | 'accepted' | 'declined' | 'closed'; from_host: boolean }

export interface MessageView { id: number; author: PersonMini | null /* null = پیام خود اپ */; mine: boolean; body: string; client_id: string | null; at: number }
export type ThreadKind = 'plan' | 'request' | 'companion';
export interface ThreadView { kind: ThreadKind; id: Id; title: string; subtitle: string; can_write: boolean; closed_reason: 'pending_over' | 'expired' | 'cap' | null; left_messages: number | null; plan_id: Id | null; other: PersonMini | null; messages: MessageView[] }
export interface ThreadRow { kind: ThreadKind; id: Id; title: string; /** نام برنامه، برای گفت‌وگوی درخواست */ plan_title: string | null; last: string; at: number; unread: number; other: PersonMini | null }

export type EventType =
  | 'request_new' | 'request_reminder' | 'request_accepted' | 'request_rejected' | 'request_expired' | 'request_full' | 'request_time_conflict' | 'request_withdrawn' | 'request_closed'
  | 'plan_changed' | 'plan_cancelled' | 'member_left' | 'member_removed' | 'member_joined' | 'time_choice' | 'plan_end_reminder' | 'plan_ended' | 'plan_auto_closed' | 'membership_closed'
  | 'event_approved' | 'event_returned'
  | 'invitation' | 'invitation_accepted' | 'companion_request' | 'companion_accepted'
  | 'no_show_filed' | 'no_show_result' | 'rating_open' | 'rating_visible' | 'chat_purge_notice' | 'media_new'
  | 'report_result' | 'operator_notice' | 'report_notice' | 'message';
export interface NewsItem { id: number; type: EventType; plan_id: Id | null; ref_id: Id | null; title: string | null; at: number; seen: boolean }
export interface Updates { last: number; items: NewsItem[] }

export interface CompanionView { id: Id | null; person: PersonMini; state: 'yes' | 'sent' | 'received' | 'suggest'; last_plan: string | null; last_plan_at: number | null; common_days: number[] }
export interface RatingPage { plan: PlanCard; until: number; people: { person: PersonMini; role: 'host' | 'companion'; given: { stars: number; text: string } | null; locked: boolean }[] }
export interface MediaView { id: Id; kind: 'photo' | 'story'; url: string; owner: PersonMini; plan_id: Id; plan_title: string; audience: 'members' | 'all'; at: number; until: number | null; can_remove: boolean }
export type ReportReason = 'harassment' | 'dangerous' | 'fake' | 'no_show' | 'other';
export interface ReportView { id: Id; about: string; reason: ReportReason; status: 'open' | 'handled' | 'dismissed'; at: number }
export interface BlockPreview { cancelled: { id: Id; title: string }[]; shared: { id: Id; title: string }[] }

export interface SearchCriteria {
  activity: Activity | null; day: string | null; day_to: string | null; not_weekdays: number[]; parts: DayPart[];
  place_ids: string[]; level: Level | null; quiet: boolean; talkative: boolean; two: boolean; women_only: boolean;
  companion: PersonMini | null; date_note: string | null;
}
export interface SearchResult {
  criteria: SearchCriteria; understood: boolean; used_model: boolean; exact: boolean; relaxed: ('part' | 'place' | 'day')[];
  plans: (PlanCard & { why: string[] })[];
}
export interface OpQueue {
  events: { plan: PlanCard; host_name: string; wanted: number; due_at: number; meet_text: string; starts_at: number }[];
  reports: { id: Id; reason: ReportReason; body: string; about: PersonMini; reporter: PersonMini; plan_id: Id | null; at: number; due_at: number; reporters_count: number }[];
  codes: { id: Id; issued_to: string | null; user: PersonMini | null; created_at: number; void_at: number | null }[];
  users: { id: Id; name: string; gender: Gender | null; closed: boolean; erased: boolean }[];
}
export interface OpStats { users: number; plans: number; requests: number; accepted: number; hit_request_cap: number; hit_message_cap: number }
/* جواب‌های فهرستی همیشه داخل {items: […]} می‌آیند، مگر آنکه بالا نوع جدا داشته باشند. نشانی‌ها: بخش ۴ نقشهٔ فنی. */
