/** باز شدن خود اپ بدون اینترنت: فقط در نسخهٔ نهایی مرورگر. داخل اپ اندروید فایل‌ها روی خود گوشی است. */
import { BASE } from './api.ts';
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator && !('Capacitor' in window)) {
  const go = async () => {
    try {
      await navigator.serviceWorker.register(BASE + '/sw.js', { scope: BASE + '/' });
      const r = await navigator.serviceWorker.ready;
      /* فایل‌هایی که پیش از آماده شدن sw گرفته شده‌اند هم نگه داشته شوند */
      r.active?.postMessage({ keep: performance.getEntriesByType('resource').map((x) => x.name) });
    } catch {}
  };
  if (document.readyState === 'complete') void go(); else window.addEventListener('load', () => void go(), { once: true });
}
