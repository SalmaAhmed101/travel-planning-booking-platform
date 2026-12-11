// Owner: M7 (Req: HTL-23, ACC-10). Client page: create review for a completed stay.
'use client';

import React, { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { loginHref } from '@/lib/auth-redirect';
import { useSession } from '@/lib/use-session';
import { Card } from '@/components/ui/Card';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { ReviewForm } from '@/features/community/ReviewForm';

function NewReviewContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const bookingId = searchParams.get('bookingId')?.trim() ?? '';
  const { user, loading } = useSession();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(
        loginHref(
          bookingId
            ? `/reviews/new?bookingId=${encodeURIComponent(bookingId)}`
            : '/reviews/new',
        ),
      );
      return;
    }
    if (user.role !== 'REGISTERED_USER') {
      router.replace('/forbidden');
    }
  }, [loading, user, bookingId, router]);

  if (loading || !user || user.role !== 'REGISTERED_USER') {
    return <Skeleton lines={6} />;
  }

  if (!bookingId) {
    return (
      <div className="space-y-4">
        <ErrorState message="No booking selected. Open a completed hotel reservation to leave a review." />
        <div className="text-center">
          <Link
            href="/bookings?tab=hotels"
            className="text-sm font-medium text-primary hover:underline"
          >
            Go to my hotel bookings
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Card>
      <ReviewForm mode="create" bookingId={bookingId} />
    </Card>
  );
}

export default function NewReviewPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <p className="mb-2 text-sm">
        <Link href="/bookings?tab=hotels" className="text-primary hover:underline">
          &larr; Back to my bookings
        </Link>
      </p>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">
        Write a hotel review
      </h1>
      <Suspense fallback={<Skeleton lines={6} />}>
        <NewReviewContent />
      </Suspense>
    </main>
  );
}