import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ErrorCode } from '../../shared/contract.ts';
/** خطای شناخته‌شده؛ خطاهای تریگر پایگاه داده هم خودکار به همین تبدیل می‌شوند. */
export class Fail extends Error { code: ErrorCode; detail?: Record<string, unknown>; status: number;
  constructor(code: ErrorCode, detail?: Record<string, unknown>, status?: number) {
    super(code); this.code = code; this.detail = detail;
    this.status = status ?? ({ unauthorized: 401, forbidden: 403, not_found: 404, too_many: 429, server: 500 } as Record<string, number>)[code] ?? 409; } }
export interface UserRow { id: string; first_name: string; birth_year: number; gender: 'f' | 'm'; job: string | null; neighborhood: string | null; photo_id: string | null;
  levels: string; free_days: string; places: string; answers: string; interests: string; is_operator: number; news_seen_id: number; created_at: number; closed_at: number | null; terms_version: string }
export interface Ctx { req: IncomingMessage; res: ServerResponse; params: Record<string, string>; query: URLSearchParams; body: any; raw: Buffer; user: UserRow | null; me: UserRow /* در مسیرهای auth:'user' همیشه هست */; ip: string }
/** auth: any = مهمان هم می‌تواند، user = واردشده، op = اپراتور. raw=true یعنی بدنه فایل است و در ctx.raw می‌آید. جواب undefined یعنی خود handler جواب داده است. */
export interface Route { method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; path: string; auth: 'any' | 'user' | 'op'; raw?: boolean; run: (c: Ctx) => unknown | Promise<unknown> }
