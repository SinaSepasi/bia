/** دادهٔ نقشه: یک بار گرفته می‌شود و موتور نقشه و بوم‌های کوچک هر دو از آن می‌خوانند. */
import { asset } from '@/lib/api.ts';
import { PLACES, placeOf } from '@shared/places.ts';
export type Pt = [number, number];
export interface Route { km?: number; loop?: number; e0?: number; e1?: number; max?: number; line: number[] }
interface Geo { w: number; h: number; gw: number; gh: number; maj: number[][]; min: number[][]; paths: number[][]; parks: [string, number[]][]; water: [string, number[]][] }
export interface MapData {
  w: number; h: number; relief: HTMLCanvasElement; contours: [number, Path2D][]; routes: Record<string, Route>;
  p: { maj: Path2D; min: Path2D; paths: Path2D; parks: Path2D; water: Path2D };
}
const RAD = Math.PI / 180, KX = Math.cos(35.8 * RAD) * 11132, KY = 11095;
export const prj = (lat: number, lon: number): Pt => [(lon - 51.17) * KX, (35.915 - lat) * KY];
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** خط‌ها با اختلاف نقطه‌ها ذخیره شده‌اند */
export const points = (o: number[]): Pt[] => { let x = o[0], y = o[1]; const r: Pt[] = [[x, y]]; for (let i = 2; i < o.length; i += 2) { x += o[i]; y += o[i + 1]; r.push([x, y]); } return r; };
export const pathOf = (l: Pt[], p = new Path2D()) => { l.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); return p; };
const joinPaths = (ls: number[][], close = false) => { const p = new Path2D(); for (const l of ls) { pathOf(points(l), p); if (close) p.closePath(); } return p; };

/** سایه‌روشن کوه‌ها با نور ثابت روز */
function makeRelief(dem: string, gw: number, gh: number, w: number) {
  const s = atob(dem.trim()), E = new Float32Array(gw * gh);
  for (let i = 0; i < E.length; i++) E[i] = (s.charCodeAt(2 * i) | (s.charCodeAt(2 * i + 1) << 8)) / 4;
  const cv = document.createElement('canvas'); cv.width = gw; cv.height = gh;
  const cx = cv.getContext('2d')!, img = cx.createImageData(gw, gh), D = img.data, cell = (w * 10) / gw, z = 1.7;
  const plain = [238, 241, 233], hill = [214, 226, 202], snow = [250, 250, 248], light = [255, 255, 255], shade = [168, 180, 164];
  const alt = 42 * RAD, az = 140 * RAD, sx = Math.sin(az) * Math.cos(alt), sy = Math.cos(az) * Math.cos(alt), sz = Math.sin(alt);
  for (let r = 0, i = 0; r < gh; r++) for (let q = 0; q < gw; q++, i++) {
    const dx = E[r * gw + Math.min(gw - 1, q + 1)] - E[r * gw + Math.max(0, q - 1)], dy = E[Math.min(gh - 1, r + 1) * gw + q] - E[Math.max(0, r - 1) * gw + q];
    const a = (-dx * z) / (2 * cell), b = (dy * z) / (2 * cell), m = Math.hypot(a, b, 1);
    const t = clamp(0.5 + ((a * sx + b * sy + sz) / m - sz) * 1.05, 0, 1), e = E[i], he = smooth(1350, 2700, e), sw = smooth(2350, 3300, e) * 0.85;
    for (let c = 0; c < 3; c++) { let v = plain[c] + (hill[c] - plain[c]) * he; v += (snow[c] - v) * sw; D[i * 4 + c] = t < 0.5 ? shade[c] + (v - shade[c]) * (0.18 + t * 1.64) : v + (light[c] - v) * (t - 0.5) * 1.5; }
    D[i * 4 + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  return cv;
}

const file = async (n: string) => { const r = await fetch(asset('/map/' + n)); if (!r.ok) throw new Error('map ' + n); return r; };
let routes: Promise<Record<string, Route>> | null = null, all: Promise<MapData> | null = null, now: MapData | null = null;
/** فقط فهرست مسیرها (۴ کیلوبایت) */
export const loadRoutes = () => (routes ??= file('routes.json').then((r) => r.json()).catch((e) => { routes = null; throw e; }));
export const mapData = () => now;
export const loadMap = () => (all ??= (async () => {
  const [geo, cont, dem, rt] = await Promise.all([file('geo.json').then((r) => r.json() as Promise<Geo>), file('contour.json').then((r) => r.json() as Promise<Record<string, number[][]>>), file('dem.b64').then((r) => r.text()), loadRoutes()]);
  const contours = Object.entries(cont).map(([l, rings]): [number, Path2D] => { const p = new Path2D(); for (const a of rings) { p.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]); p.closePath(); } return [+l, p]; });
  return (now = {
    w: geo.w, h: geo.h, relief: makeRelief(dem, geo.gw, geo.gh, geo.w), contours, routes: rt,
    p: { maj: joinPaths(geo.maj), min: joinPaths(geo.min), paths: joinPaths(geo.paths), parks: joinPaths(geo.parks.map((x) => x[1]), true), water: joinPaths(geo.water.map((x) => x[1]), true) },
  });
})().catch((e) => { all = null; throw e; }));

export const drawContours = (c: CanvasRenderingContext2D, k: number, d: MapData) => { for (const [l, p] of d.contours) { const b = l % 300 === 0; c.strokeStyle = `rgba(52,72,44,${b ? 0.42 : 0.2})`; c.lineWidth = (b ? 1.1 : 0.7) / k; c.stroke(p); } };
export function drawLine(c: CanvasRenderingContext2D, k: number, l: Pt[], on: boolean, w = 5) {
  const p = pathOf(l); c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = '#fff'; c.lineWidth = (on ? w + 3 : w) / k; c.stroke(p); c.strokeStyle = on ? '#F25C1B' : '#7C7C80'; c.lineWidth = (on ? w : w - 2.5) / k; c.stroke(p);
}
const lines = new Map<string, Pt[]>();
export function routeLine(placeId: string, d: MapData): Pt[] | null {
  const id = placeOf(placeId)?.route, r = id ? d.routes[id] : null; if (!id || !r) return null;
  let l = lines.get(id); if (!l) lines.set(id, (l = points(r.line))); return l;
}
/** نقطهٔ مقصد روی نقشه: انتهای مسیر کوه، یا خود پارک */
export function spotOf(placeId: string, d: MapData): Pt {
  const p = placeOf(placeId) ?? PLACES[0], l = routeLine(placeId, d);
  return p.mountain && l && !d.routes[p.route!].loop ? l[l.length - 1] : prj(p.lat, p.lon);
}
