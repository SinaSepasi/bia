'use client';
import { useState } from 'react';
import { Avatar } from '@/ui/index.tsx';
import type { MediaView } from '@shared/contract.ts';
import { Viewer } from './Viewer.tsx';
import c from './stories.module.css';
/** عکس صاحب استوری با حلقهٔ رنگی؛ با لمس، استوری‌ها باز می‌شوند. بدون استوری چیزی نشان نمی‌دهد. big برای بالای پروفایل */
export function StoryRing({ items, big }: { items: MediaView[]; big?: boolean }) {
  const [open, set] = useState(false); if (!items.length) return null;
  const list = [...items].sort((a, b) => a.at - b.at), o = items[0].owner;
  return <><button type="button" className={c.ring} onClick={() => set(true)} aria-label={`دیدن استوری‌های ${o.name}`}><Avatar p={o} big={big} /></button>{open && <Viewer items={list} onClose={() => set(false)} />}</>;
}
