// Owner: M2 (Req: ACC-08, ACC-07a, ACC-13)
// Dynamic SSR: needs the signed-in user (also allowed while a temporary password is pending).
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { Skeleton } from '@/components/ui/feedback';
import { ChangePasswordForm } from '@/features/accounts/ChangePasswordForm';

export const metadata: Metadata = {
  title: 'Change password | Safarny',
  robots: { index: false },
};

export default async function ChangePasswordPage() {
  const user = await getSession();
  if (!user) redirect('/login?next=%2Fchange-password');

  return (
    <div className="py-8 sm:py-12">
      <Suspense fallback={<Skeleton lines={6} />}>
        <ChangePasswordForm role={user.role} />
      </Suspense>
    </div>
  );
}
