import { useEffect, type RefObject } from 'react';
/** نوار افقی با ماوس: چرخ ماوس و کشیدن. لمس دست‌نخورده می‌ماند. step یعنی هر چرخش یک کارت جلو برود. */
export function useMouseScroll(ref: RefObject<HTMLElement | null>, step?: (dir: 1 | -1) => void, key?: unknown) {
  useEffect(() => {
    const el = ref.current; if (!el) return; let from: number | null = null, start = 0, last = 0, dragged = false;
    const wheel = (e: WheelEvent) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); if (!step) { el.scrollLeft -= e.deltaY; return; } if (e.timeStamp - last > 260) { last = e.timeStamp; step(e.deltaY > 0 ? 1 : -1); } };
    const down = (e: PointerEvent) => { if (e.pointerType !== 'mouse' || e.button) return; from = e.clientX; start = el.scrollLeft; dragged = false; };
    const move = (e: PointerEvent) => { if (from == null) return; const d = e.clientX - from; if (!dragged && Math.abs(d) < 6) return; dragged = true; el.style.scrollSnapType = 'none'; el.scrollLeft = start - d; };
    const up = (e: PointerEvent) => { if (from == null) return; const d = e.clientX - from; from = null; el.style.scrollSnapType = ''; if (dragged && step) step(d > 0 ? 1 : -1); };
    const click = (e: MouseEvent) => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, noDrag = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); el.addEventListener('click', click, true); el.addEventListener('dragstart', noDrag);
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); el.removeEventListener('click', click, true); el.removeEventListener('dragstart', noDrag); };
  }, [ref, key]);
}
