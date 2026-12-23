import type { NextConfig } from 'next';
const base = process.env.BIA_BASE ?? '';
export default {
  output: 'export', reactStrictMode: false, trailingSlash: true, images: { unoptimized: true }, devIndicators: false,
  basePath: base, env: { NEXT_PUBLIC_BASE: base, NEXT_PUBLIC_API: process.env.BIA_API ?? '' },
  experimental: { externalDir: true }, turbopack: { root: __dirname + '/..' },
} satisfies NextConfig;
