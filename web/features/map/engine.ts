/** موتور نقشه: یک نمونه برای کل اپ. تا وقتی active نیست هیچ چیزی نمی‌کشد. */
import { PLACES } from '@shared/places.ts';
import { clamp, drawContours, drawLine, loadMap, prj, routeLine, type MapData, type Pt } from './data.ts';
export interface Pin { id: string; x: number; y: number; on: boolean; /** پر شده */ dim: boolean; label: string; text: string; color: string; name: string; photo: string | null }
interface Box { pin: Pin; el: HTMLDivElement; html: string; dx: number; dy: number }
type Pad = [number, number, number, number];
interface FocusOpt { pad: Pad; max: number; lead?: boolean }
const SPOTS: [string, number, number][] = [['میدان آزادی', 35.6997, 51.338], ['تجریش', 35.8045, 51.434], ['ونک', 35.7575, 51.41], ['صادقیه', 35.7215, 51.332], ['کن', 35.785, 51.27], ['سعادت‌آباد', 35.787, 51.376], ['پونک', 35.76, 51.327]];
const LABELS = [...PLACES.map((p) => ({ t: p.name, p: prj(p.lat, p.lon), s: 13, k: 0 })), ...SPOTS.map(([t, a, b]) => ({ t, p: prj(a, b), s: 12, k: 0.17 }))];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** فضای خالی پایین نقشه، پشت کارت‌ها */
const UNDER = 340;

class MapEngine {
  k = 0.2; x = 0; y = 0; w = 0; h = 0;
  state: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
  onPick: (id: string) => void = () => {};
  private subs = new Set<() => void>(); private d: MapData | null = null; private active = false; private dirty = true;
  private cv!: HTMLCanvasElement; private cx!: CanvasRenderingContext2D; private layer!: HTMLElement; private dpr = 1;
  private boxes: Box[] = []; private lines: { place: string; on: boolean }[] = []; private raf = 0; private anim = 0; private target: { pts: Pt[]; o: FocusOpt } | null = null;

  subscribe = (f: () => void) => { this.subs.add(f); return () => void this.subs.delete(f); };
  private set(s: MapEngine['state']) { this.state = s; this.subs.forEach((f) => f()); }
  get data() { return this.d; }

  attach(cv: HTMLCanvasElement, layer: HTMLElement) {
    this.cv = cv; this.layer = layer; this.cx = cv.getContext('2d')!; this.boxes = [];
    this.gestures(); const ro = new ResizeObserver(() => this.size()); ro.observe(cv.parentElement!);
    return () => ro.disconnect();
  }
  async show(on: boolean) {
    this.active = on; if (!on) { this.anim = 0; return; }
    if (this.d) { if (this.dirty) this.ask(); return; }
    if (this.state === 'loading') return;
    this.set('loading');
    try { this.d = await loadMap(); this.size(); this.set('ready'); void document.fonts?.load('500 13px IRANYekan', 'درکه').then(() => this.ask(), () => {}); } catch { this.set('failed'); }
  }
  private size() {
    const b = this.cv.parentElement!.getBoundingClientRect(); if (!b.width || !b.height || !this.d) return;
    const mid = this.w ? [(this.w / 2 - this.x) / this.k, (this.h / 2 - this.y) / this.k] : null;
    this.w = b.width; this.h = b.height; this.dpr = Math.min(2, devicePixelRatio || 1); this.cv.width = this.w * this.dpr; this.cv.height = this.h * this.dpr;
    if (mid) { this.x = this.w / 2 - mid[0] * this.k; this.y = this.h / 2 - mid[1] * this.k; }
    if (this.target) this.focus(this.target.pts, this.target.o, true);
    this.fit(); this.ask();
  }
  min() { return this.d ? Math.max((this.w + 6) / this.d.w, (this.h + 6) / this.d.h) : 0.1; }
  private fit() { this.k = clamp(this.k, this.min(), 1.6); this.x = clamp(this.x, this.w - this.d!.w * this.k + 3, -3); this.y = clamp(this.y, this.h - this.d!.h * this.k - UNDER, -3); }
  private ask() { this.dirty = true; if (!this.raf && this.active && this.d) this.raf = requestAnimationFrame(() => { this.raf = 0; if (this.active) this.draw(); }); }

  private draw() {
    const c = this.cx, k = this.k, d = this.d!, r = this.dpr; if (!this.w) return; this.dirty = false;
    c.setTransform(r * k, 0, 0, r * k, r * this.x, r * this.y); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.lineJoin = c.lineCap = 'round';
    c.fillStyle = '#EEF1E9'; c.fillRect(-9e3, -9e3, 3e4, 3e4); c.drawImage(d.relief, 0, 0, d.w, d.h); drawContours(c, k, d);
    c.fillStyle = 'rgba(116,166,104,.62)'; c.fill(d.p.parks); c.fillStyle = 'rgba(120,170,190,.95)'; c.fill(d.p.water);
    const z = clamp(k / 0.2, 0.8, 2.2);
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = (0.9 * z) / k; c.stroke(d.p.min);
    c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = (1.4 * z) / k; c.stroke(d.p.maj);
    c.strokeStyle = 'rgba(92,74,58,.55)'; c.lineWidth = 1 / k; c.setLineDash([4 / k, 3 / k]); c.stroke(d.p.paths); c.setLineDash([]);
    for (const l of this.lines) { const p = routeLine(l.place, d); if (p) drawLine(c, k, p, l.on); }
    c.setTransform(r, 0, 0, r, 0, 0); this.place(); this.labels(c);
  }
  private labels(c: CanvasRenderingContext2D) {
    const used = this.boxes.map(({ pin: p, dx, dy }) => { const X = p.x * this.k + this.x + dx, Y = p.y * this.k + this.y + dy; return [X - 50, Y - 48, X + 50, Y + 2]; });
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(244,248,242,.92)'; c.lineWidth = 3.5; c.fillStyle = '#10281F';
    for (const L of LABELS) {
      if (this.k < L.k) continue; const X = L.p[0] * this.k + this.x, Y = L.p[1] * this.k + this.y + 8; if (X < 30 || Y < 14 || X > this.w - 30 || Y > this.h - 12) continue;
      c.font = `500 ${L.s}px IRANYekan, Vazirmatn, sans-serif`; const w = c.measureText(L.t).width / 2 + 5, b = [X - w, Y - 10, X + w, Y + 10];
      if (used.some((u) => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1])) continue;
      used.push(b); c.strokeText(L.t, X, Y); c.fillText(L.t, X, Y);
    }
  }
  /** سنجاق‌های نزدیک به هم کنار می‌روند تا هر کدام جدا لمس شود */
  private place() {
    const W = this.w, H = this.h, B = this.boxes.map((b) => ({ b, x: b.pin.x * this.k + this.x, y: b.pin.y * this.k + this.y, dx: 0, dy: 0 }));
    const keep = (b: (typeof B)[0]) => { if (b.x > -10 && b.x < W + 10) b.dx = clamp(b.x + b.dx, 56, W - 56) - b.x; if (b.y > -10 && b.y < H + 30) b.dy = clamp(b.y + b.dy, 54, H - 18) - b.y; };
    for (let n = 0; n < 40; n++) {
      let moved = false; B.forEach(keep);
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
        const a = B[i], b = B[j], X = b.x + b.dx - a.x - a.dx, Y = b.y + b.dy - a.y - a.dy, ox = 108 - Math.abs(X), oy = 48 - Math.abs(Y); if (ox <= 0.5 || oy <= 0.5) continue; moved = true;
        if (ox < oy * 1.25) { const s = ((X < 0 || (X === 0 && i % 2) ? -1 : 1) * ox) / 2; a.dx -= s; b.dx += s; } else { const s = ((Y < 0 ? -1 : 1) * oy) / 2; a.dy -= s; b.dy += s; }
      }
      if (!moved) break;
    }
    for (const q of B) {
      keep(q); q.b.dx = q.dx; q.b.dy = q.dy; const s = q.b.el.style;
      s.setProperty('--dx', q.dx.toFixed(1) + 'px'); s.setProperty('--dy', q.dy.toFixed(1) + 'px'); s.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
      s.visibility = q.x < -20 || q.y < -10 || q.x > W + 20 || q.y > H + 70 ? 'hidden' : 'inherit';
    }
  }
  /** سنجاق‌ها و خط مسیرها؛ سنجاق با همان شناسه از نو ساخته نمی‌شود */
  setPins(list: Pin[], lines: { place: string; on: boolean }[]) {
    const old = new Map(this.boxes.map((b) => [b.pin.id, b]));
    this.boxes = list.map((pin) => {
      const q = old.get(pin.id); old.delete(pin.id); const html = JSON.stringify([pin.label, pin.text, pin.color, pin.name, pin.photo]);
      const el = q?.el ?? this.layer.appendChild(Object.assign(document.createElement('div'), { className: 'pinbox' }));
      if (q?.html !== html) {
        const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'pin' }); btn.setAttribute('aria-label', pin.label); btn.onclick = () => this.onPick(pin.id);
        const av = pin.photo ? Object.assign(document.createElement('img'), { className: 'av', src: pin.photo, alt: '' }) : Object.assign(document.createElement('span'), { className: 'av ltx', textContent: pin.name[0] ?? '' }); av.style.fontSize = '14px';
        const dot = document.createElement('i'); dot.style.background = pin.color; btn.append(av, pin.text, dot); el.replaceChildren(btn);
      }
      const btn = el.firstElementChild as HTMLElement; btn.classList.toggle('on', pin.on); btn.style.color = pin.dim && !pin.on ? 'var(--l2)' : ''; btn.setAttribute('aria-pressed', String(pin.on)); el.style.zIndex = pin.on ? '4' : '2';
      return { pin, el, html, dx: q?.dx ?? 0, dy: q?.dy ?? 0 };
    });
    for (const b of old.values()) b.el.remove();
    this.lines = lines; this.ask();
  }
  focus(pts: Pt[], o: FocusOpt, now = false) {
    this.target = { pts, o }; if (!this.w || !this.d || !pts.length) return;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = o.pad;
    const want = Math.min((this.w - pad[1] - pad[3]) / Math.max(x1 - x0, 1), Math.max(40, this.h - pad[0] - pad[2]) / Math.max(y1 - y0, 1)), k = clamp(want, this.min(), Math.max(o.max, this.min())), lead = o.lead && want < k;
    const cx = lead ? xs[0] : (x0 + x1) / 2, cy = lead ? ys[0] : (y0 + y1) / 2;
    const X = clamp((this.w + pad[3] - pad[1]) / 2 - cx * k, this.w - this.d.w * k + 3, -3), Y = clamp((this.h + pad[0] - pad[2]) / 2 - cy * k, this.h - this.d.h * k - UNDER, -3);
    if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.anim = 0; this.k = k; this.x = X; this.y = Y; this.ask(); return; }
    const a = { k: this.k, x: this.x, y: this.y }, t0 = performance.now(), id = (this.anim = Math.random());
    const step = (t: number) => { if (id !== this.anim) return; const u = clamp((t - t0) / 650, 0, 1), e = 1 - (1 - u) ** 3; this.k = lerp(a.k, k, e); this.x = lerp(a.x, X, e); this.y = lerp(a.y, Y, e); this.fit(); this.ask(); if (u < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  zoom(f: number, cx = this.w / 2, cy = this.h / 2) {
    if (!this.d) return; this.anim = 0; this.target = null; const k = clamp(this.k * f, this.min(), 1.6);
    this.x = cx - ((cx - this.x) * k) / this.k; this.y = cy - ((cy - this.y) * k) / this.k; this.k = k; this.fit(); this.ask();
  }
  private gestures() {
    const P = new Map<number, Pt>(), el = this.cv.parentElement!; let gap = 0;
    const pos = (e: MouseEvent): Pt => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    this.cv.onpointerdown = (e) => { P.set(e.pointerId, pos(e)); this.cv.setPointerCapture(e.pointerId); this.anim = 0; this.target = null; gap = 0; };
    this.cv.onpointermove = (e) => {
      const a = P.get(e.pointerId); if (!a || !this.d) return; const b = pos(e); P.set(e.pointerId, b);
      if (P.size === 1) { this.x += b[0] - a[0]; this.y += b[1] - a[1]; this.fit(); this.ask(); return; }
      const [u, v] = [...P.values()], g = Math.hypot(u[0] - v[0], u[1] - v[1]); if (gap) this.zoom(g / gap, (u[0] + v[0]) / 2, (u[1] + v[1]) / 2); gap = g;
    };
    this.cv.onpointerup = this.cv.onpointercancel = (e) => { P.delete(e.pointerId); gap = 0; };
    el.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); this.zoom(Math.exp(-e.deltaY * 0.0015), p[0], p[1]); }, { passive: false });
  }
}
export const map = new MapEngine();
