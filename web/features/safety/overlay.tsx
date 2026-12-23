'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
/** برگه را بیرون از بدنهٔ لغزندهٔ صفحه می‌نشاند تا همیشه تمام قاب را بگیرد */
export function Portal({ children }: { children: ReactNode }) {
  const [el, set] = useState<HTMLElement | null>(null);
  useEffect(() => set(document.getElementById('app')), []);
  return el ? createPortal(children, el) : null;
}
/** گام‌های داخل یک Sheet: برگشت هر بار یک گام عقب می‌رود. pop را به onClose برگه بدهید. finish یعنی کار تمام شد و برگشت بعدی کل برگه را می‌بندد. */
export function useSteps<T extends string>(first: T, onClose: () => void) {
  const [stack, set] = useState<T[]>([first]), n = useRef(1), over = useRef(false), closing = useRef(false);
  return {
    step: stack[stack.length - 1],
    go(t: T) { window.history.pushState({ ...window.history.state, sheet: 1 }, ''); n.current++; set((s) => [...s, t]); },
    finish(t: T) { over.current = true; set((s) => [...s, t]); },
    pop() {
      if (closing.current || n.current < 2) return onClose();
      if (over.current) { closing.current = true; window.history.go(1 - n.current); return; }
      n.current--; set((s) => s.slice(0, -1));
    },
    close() { closing.current = true; window.history.go(-n.current); },
  };
}
