import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import type { ServerResponse } from 'node:http';
/** اگر BIA_WEB پوشهٔ web/out را نشان بدهد، همین سرور صفحه‌ها را هم می‌دهد. روی سرور اصلی این کار با nginx است. */
const DIR = process.env.BIA_WEB || '';
const TYPE: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.b64': 'text/plain', '.webmanifest': 'application/manifest+json' };
export function site(path: string, res: ServerResponse): boolean {
  if (!DIR) return false;
  let f: string; try { f = normalize(join(DIR, decodeURIComponent(path))); } catch { return false; }
  if (f !== normalize(DIR) && !f.startsWith(normalize(DIR + sep))) return false;
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f)) f = f.replace(/\.__PAGE__\.txt$/, sep + '__PAGE__.txt'); // نام این فایل در ساخت ویندوز فرق دارد
  const ok = existsSync(f); if (!ok) f = join(DIR, '404.html'); if (!existsSync(f)) return false;
  res.writeHead(ok ? 200 : 404, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream', 'cache-control': path.startsWith('/_next/static/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
  createReadStream(f).on('error', () => res.destroy()).pipe(res); return true;
}
