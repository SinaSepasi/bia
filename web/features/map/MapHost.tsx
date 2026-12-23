'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { map } from './engine.ts';
/** نقشه پشت همهٔ صفحه‌ها می‌ماند، ولی فقط روی صفحهٔ اول دیده می‌شود و فقط همان‌جا کار می‌کند */
export function MapHost() {
  const on = /^\/?(index\.html)?$/.test(usePathname() || '/'), cv = useRef<HTMLCanvasElement>(null), pins = useRef<HTMLDivElement>(null);
  useEffect(() => map.attach(cv.current!, pins.current!), []);
  useEffect(() => { void map.show(on); }, [on]);
  return <div id="mw" className={on ? 'on' : ''} aria-hidden={!on}><canvas id="map" ref={cv} role="img" aria-label="نقشهٔ تهران" /><div id="pins" ref={pins} /></div>;
}
