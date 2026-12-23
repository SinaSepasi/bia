import { Suspense } from 'react';
import { NewsScreen } from '@/features/news/NewsScreen.tsx';
export default function Page() { return <Suspense><NewsScreen /></Suspense>; }
