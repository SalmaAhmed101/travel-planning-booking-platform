// Owner: M2 (Req: ACC-04, ACC-05, ACC-10)
// Static shell (no data); the form is a client component that reads ?next=.
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/feedback';
import { LoginForm } from '@/features/accounts/LoginForm';

export const metadata: Metadata = {
  title: 'Sign in | Safarny',
  description: 'Sign in to book flights and hotels and plan your itineraries.',
};

export default function LoginPage() {
  return (
    <div className="py-8 sm:py-12">
      <Suspense fallback={<Skeleton lines={6} />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
