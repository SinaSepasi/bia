'use client';
import { useEffect, useRef } from 'react';
import { placeOf } from '@shared/places.ts';
import { drawContours, drawLine, loadMap, prj, routeLine, type MapData, type Pt } from './data.ts';
/** بوم آمادهٔ هر مقصد در هر اندازه؛ فهرست بلند دوباره کشیده نمی‌شود */
const done = new Map<string, HTMLCanvasElement>();
function paint(placeId: string, w: number, h: number, pad: number, low: number, z: number, d: MapData) {
  const key = [placeId, w, h, pad, low, z].join(), old = done.get(key); if (old) return old;
  const cv = document.createElement('canvas'), c = cv.getContext('2d')!; cv.width = w * z; cv.height = h * z;
  const p = placeOf(placeId), line = routeLine(placeId, d), o = p ? prj(p.lat, p.lon) : ([d.w / 2, d.h / 2] as Pt), R = 90, box = line ?? ([[o[0] - R, o[1] - R], [o[0] + R, o[1] + R]] as Pt[]);
  const X = box.map((a) => a[0]), Y = box.map((a) => a[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  const k = Math.max(0.05, Math.min((w - 2 * pad) / (x1 - x0), (h - low - 2 * pad) / (y1 - y0), 1.1));
  c.fillStyle = '#EEF1E9'; c.fillRect(0, 0, cv.width, cv.height);
  c.setTransform(z * k, 0, 0, z * k, z * (w / 2 - ((x0 + x1) / 2) * k), z * ((h - low) / 2 - ((y0 + y1) / 2) * k)); c.imageSmoothingQuality = 'high'; c.drawImage(d.relief, 0, 0, d.w, d.h); drawContours(c, k, d);
  c.fillStyle = 'rgba(143,178,112,.8)'; c.fill(d.p.parks); c.fillStyle = '#8DB9CC'; c.fill(d.p.water); c.strokeStyle = 'rgba(255,254,250,.9)'; c.lineWidth = 1.6 / k; c.stroke(d.p.maj);
  if (line) drawLine(c, k, line, true, w > 100 ? 5 : 4);
  else { c.beginPath(); c.arc(o[0], o[1], R * 0.8, 0, 7); c.fillStyle = 'rgba(242,92,27,.22)'; c.fill(); c.strokeStyle = '#F25C1B'; c.lineWidth = 2.5 / k; c.stroke(); }
  if (done.size > 80) done.clear(); done.set(key, cv); return cv;
}
/** بوم کوچک مسیر یک مقصد (یا محدوده‌اش)، برای کارت و سربرگ. اندازه را از style یا کلاس پدر می‌گیرد. */
export function RouteThumb({ placeId, pad = 10, low = 0, style }: { placeId: string; pad?: number; /** جای خالی پایین بوم، برای نوشته */ low?: number; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!; let live = true, seen = false;
    const draw = async () => {
      let d: MapData; try { d = await loadMap(); } catch { return; }
      const w = Math.round(cv.clientWidth), h = Math.round(cv.clientHeight); if (!live || !w || !h) return;
      const src = paint(placeId, w, h, pad, low, Math.min(3, Math.ceil(devicePixelRatio || 2)), d); if (cv.width !== src.width) cv.width = src.width; if (cv.height !== src.height) cv.height = src.height; cv.getContext('2d')!.drawImage(src, 0, 0);
    };
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { seen = true; io.disconnect(); void draw(); } }, { rootMargin: '200px' }); io.observe(cv);
    const ro = new ResizeObserver(() => { if (seen) void draw(); }); ro.observe(cv);
    return () => { live = false; io.disconnect(); ro.disconnect(); };
  }, [placeId, pad, low]);
  return <canvas ref={ref} style={style} aria-hidden />;
}
