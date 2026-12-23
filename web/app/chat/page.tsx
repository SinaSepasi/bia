import { Suspense } from 'react';
import { ChatScreen } from '@/features/chat/ChatScreen.tsx';
export default function Page() { return <Suspense><ChatScreen /></Suspense>; }
