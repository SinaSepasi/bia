import { Suspense } from 'react';
import { UserScreen } from '@/features/people/UserScreen.tsx';
export default function Page() { return <Suspense><UserScreen /></Suspense>; }
