// Owner: M7 (Req: HTL-23). Client page: edit or delete own review.
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { useSession } from '@/lib/use-session';
import { Card } from '@/components/ui/Card';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { ReviewForm } from '@/features/community/ReviewForm';
import type { HotelReview } from '@/features/community/review-types';

export default function EditReviewPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const router = useRouter();
  const { user, loading: sessionLoading } = useSession();

  const [review, setReview] = useState<HotelReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReview = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<HotelReview>(`/api/reviews/${id}`);
      setReview(data);
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 401) {
          router.replace(loginHref(`/reviews/${id}/edit`));
          return;
        }
        if (e.status === 403) {
          router.replace('/forbidden');
          return;
        }
        setError(e.message);
      } else {
        setError('Could not load review.');
      }
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    if (sessionLoading) return;
    if (!user) {
      router.replace(loginHref(`/reviews/${id}/edit`));
      return;
    }
    if (user.role !== 'REGISTERED_USER') {
      router.replace('/forbidden');
      return;
    }
    void loadReview();
  }, [sessionLoading, user, id, router, loadReview]);

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <p className="mb-2 text-sm">
        <Link
          href={review ? `/reviews/hotel/${review.hotelId}` : '/bookings?tab=hotels'}
          className="text-primary hover:underline"
        >
          &larr; Back to reviews
        </Link>
      </p>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">
        Edit your review
      </h1>

      {sessionLoading || loading ? (
        <Skeleton lines={6} />
      ) : error || !review ? (
        <ErrorState
          message={error ?? 'Review not found.'}
          onRetry={() => void loadReview()}
        />
      ) : (
        <Card>
          <ReviewForm mode="edit" initialReview={review} />
        </Card>
      )}
    </main>
  );
}