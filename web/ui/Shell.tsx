'use client';
import { useEffect, type ReactNode } from 'react';
import { refreshMe, useMe } from '@/lib/api.ts';
import { startUpdates } from '@/lib/updates.ts';
import '@/lib/sw.ts';
import { MapHost } from '@/features/map/MapHost.tsx';
import { Toaster } from './index.tsx';
/** قاب اصلی؛ نقشه همیشه پشت صفحه‌ها می‌ماند و دوباره ساخته نمی‌شود */
export function Shell({ children }: { children: ReactNode }) {
  const { me } = useMe(), id = me?.id;
  useEffect(() => { void refreshMe(); }, []);
  useEffect(() => (id ? startUpdates() : undefined), [id]);
  return <div id="app"><MapHost />{children}<Toaster /></div>;
}
