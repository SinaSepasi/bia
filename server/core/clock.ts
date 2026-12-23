/** تنها منبع زمان. در آزمون با setOffset جلو می‌رود. */
let offset = 0;
export const now = () => Math.floor(Date.now() / 1000) + offset;
export const advance = (s: number) => { offset += s; return now(); };
