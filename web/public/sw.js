/* پوستهٔ اپ و فایل‌های ثابت را نگه می‌دارد تا «بیا» بدون اینترنت باز شود. نشانی‌های /api/ هیچ‌وقت نگه داشته نمی‌شود. */
const CACHE = 'bia-1', SCOPE = self.registration.scope, BASE = new URL(SCOPE).pathname;
const PAGES = ['', 'chat/', 'chats/', 'news/', 'plan/', 'plans/', 'me/', 'companions/', 'rate/', 'safety/', 'terms/', 'search/', 'new/', 'user/', 'login/', 'setup/', 'welcome/'];
const mine = (u) => u.origin === self.location.origin && u.pathname.startsWith(BASE) && !u.pathname.startsWith(BASE + 'api/') && !u.pathname.startsWith('/api/');
const MARK = SCOPE + '__build';
const good = (r) => r && r.ok && !r.redirected && r.type === 'basic';
const assets = (html) => [...new Set(html.match(/[^"'\s\\()]*\/_next\/static\/[^"'\s\\()?]+/g) || [])].map((p) => new URL(p, SCOPE).href);

async function keep(cache, url) {
  if (await cache.match(url)) return;
  const r = await fetch(url); if (!good(r)) return;
  await cache.put(url, r.clone());
  /* قلم‌ها و عکس‌های داخل css */
  if (/\.css$/.test(new URL(url).pathname)) await Promise.allSettled([...(await r.text()).matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => new URL(m[1], url)).filter(mine).map((u) => keep(cache, u.href)));
}
/** همهٔ صفحه‌ها و فایل‌هایشان را می‌گیرد و فایل‌های نسخهٔ قبلی را پاک می‌کند */
async function fill() {
  const cache = await caches.open(CACHE), want = new Set();
  const all = await Promise.allSettled(PAGES.map(async (p) => {
    const url = SCOPE + p, r = await fetch(url, { cache: 'no-cache' }); if (!good(r)) throw new Error(p);
    for (const a of assets(await r.clone().text())) want.add(a);
    await cache.put(url, r);
  }));
  await Promise.allSettled([...want].map((u) => keep(cache, u)));
  if (!all.every((x) => x.status === 'fulfilled')) return;
  /* نشان نسخه جداست، چون خود صفحه‌ها با هر بازدید تازه می‌شوند */
  await cache.put(MARK, (await cache.match(SCOPE)).clone());
  return want;
}
self.addEventListener('install', (e) => e.waitUntil(fill().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('bia-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
/* با هر باز شدن اپ: فایل‌های گرفته‌شده نگه داشته می‌شود و اگر نسخهٔ تازه‌ای آمده باشد، همه از نو */
self.addEventListener('message', (e) => {
  if (!e.data || !Array.isArray(e.data.keep)) return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE), urls = e.data.keep.map((u) => new URL(u)).filter(mine);
    const [old, fresh] = await Promise.all([cache.match(MARK).then((r) => r && r.text()), fetch(SCOPE, { cache: 'no-cache' }).then((r) => (good(r) ? r.text() : null), () => null)]);
    if (fresh && fresh !== old) {
      const want = await fill();
      if (want) { for (const u of urls) want.add(u.origin + u.pathname); for (const r of await cache.keys()) if (r.url.includes('/_next/static/') && !want.has(r.url.split('?')[0])) await cache.delete(r); }
    }
    await Promise.allSettled(urls.map((u) => keep(cache, u.href)));
  })());
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE), nav = req.mode === 'navigate', key = nav ? req.url.split(/[?#]/)[0] : req.url;
  const net = fetch(req).then((r) => { if (good(r)) void cache.put(key, r.clone()); return r; });
  const saved = async () => (await cache.match(key, { ignoreSearch: true })) || (nav && ((await cache.match(key.replace(/\/?$/, '/'))) || (await cache.match(SCOPE))));
  /* آنتن ضعیف: بعد از ۴ ثانیه نسخهٔ نگه‌داشته‌شده */
  const slow = new Promise((ok) => setTimeout(ok, 4000)).then(saved);
  try { return await Promise.race([net, slow.then((r) => r || net)]); } catch { return (await saved()) || Response.error(); }
}
async function cacheFirst(req) {
  const cache = await caches.open(CACHE), hit = await cache.match(req); if (hit) return hit;
  const r = await fetch(req); if (good(r)) void cache.put(req, r.clone()); return r;
}
async function refresh(e) {
  const cache = await caches.open(CACHE), hit = await cache.match(e.request);
  const net = fetch(e.request).then((r) => { if (good(r)) void cache.put(e.request, r.clone()); return r; });
  if (!hit) return net; e.waitUntil(net.catch(() => {})); return hit;
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !mine(u) || e.request.headers.has('range') || u.pathname === BASE + 'sw.js') return;
  if (u.pathname.includes('/_next/static/')) e.respondWith(cacheFirst(e.request));
  else if (e.request.mode === 'navigate' || u.pathname.endsWith('.txt')) e.respondWith(networkFirst(e.request));
  else e.respondWith(refresh(e));
});
