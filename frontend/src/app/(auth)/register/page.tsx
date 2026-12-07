// Owner: M2 (Req: ACC-01, ACC-18)
// Static shell (no data); the form is a client component that reads ?next=.
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/feedback';
import { RegisterForm } from '@/features/accounts/RegisterForm';

export const metadata: Metadata = {
  title: 'Create an account | Safarny',
  description:
    'Create a free Safarny account to book flights and hotels and plan itineraries.',
};

export default function RegisterPage() {
  return (
    <div className="py-8 sm:py-12">
      <Suspense fallback={<Skeleton lines={8} />}>
        <RegisterForm />
      </Suspense>
    </div>
  );
}
