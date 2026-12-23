import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Shell } from '@/ui/Shell.tsx';
export const metadata: Metadata = { title: 'بیا', description: 'همراه مسیر بعدی‌تان را پیدا کنید' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#D4420A', interactiveWidget: 'resizes-content' };
/* ایران‌یکان در مخزن نیست؛ اگر فایلش نباشد، وزیرمتن می‌آید */
const font = [400, 500, 600, 700].map((w) => `@font-face{font-family:IRANYekan;font-weight:${w};font-display:swap;src:url(${process.env.BIA_BASE ?? ''}/fonts/iranyekan-${w}.woff2) format('woff2')}`).join('');
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="fa" dir="rtl"><head><style dangerouslySetInnerHTML={{ __html: font }} /><link rel="icon" href={(process.env.BIA_BASE ?? '') + '/img/icon192.png'} /></head><body><Shell>{children}</Shell></body></html>; }
