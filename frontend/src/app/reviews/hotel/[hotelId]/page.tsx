// Owner: M7 (Req: HTL-24, ACC-12). Dynamic SSR: hotel reviews and rating stats.
import Link from 'next/link';
import { Star } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState } from '@/components/ui/feedback';
import { ReviewCardActions } from '@/features/community/ReviewCardActions';
import { authorName, formatDay } from '@/features/community/blog-utils';
import type { HotelReviewsResponse } from '@/features/community/review-types';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Hotel Reviews',
};

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={
            i <= Math.round(value)
              ? 'h-4 w-4 fill-amber-400 text-amber-500'
              : 'h-4 w-4 text-muted/40'
          }
        />
      ))}
    </span>
  );
}

export default async function HotelReviewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ hotelId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { hotelId } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  let data: HotelReviewsResponse | null = null;
  let errorMessage: string | null = null;
  let hotelName: string | null = null;

  try {
    const [reviewsRes, hotelRes] = await Promise.all([
      serverFetch<HotelReviewsResponse>(
        `/api/hotels/${hotelId}/reviews?page=${page}`,
        { auth: false },
      ),
      serverFetch<{ name?: string }>(`/api/hotels/${hotelId}`, {
        auth: false,
      }).catch(() => null),
    ]);
    data = reviewsRes;
    hotelName = hotelRes?.name ?? null;
  } catch (e) {
    errorMessage =
      e instanceof ApiError ? e.message : 'Could not load hotel reviews.';
  }

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <div>
        <p className="mb-2 text-sm">
          <Link href={`/hotels/${hotelId}`} className="text-primary hover:underline">
            &larr; Back to {hotelName ?? 'hotel'}
          </Link>
        </p>
        <h1 className="text-2xl font-semibold text-foreground">
          {hotelName ? `${hotelName} — Reviews` : 'Hotel Reviews'}
        </h1>
      </div>

      {errorMessage || !data ? (
        <div className="space-y-4">
          <ErrorState message={errorMessage ?? 'Something went wrong.'} />
          <div className="text-center">
            <Link
              href={`/reviews/hotel/${hotelId}?page=${page}`}
              className="text-sm font-medium text-primary hover:underline"
            >
              Try again
            </Link>
          </div>
        </div>
      ) : (
        <>
          <Card>
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-3xl font-bold text-foreground">
                  {data.stats.average.toFixed(1)}
                  <span className="text-base font-normal text-muted"> / 5</span>
                </p>
                <Stars value={data.stats.average} />
                <p className="text-sm text-muted">
                  Based on {data.stats.count}{' '}
                  {data.stats.count === 1 ? 'review' : 'reviews'}
                </p>
              </div>

              <div className="w-full max-w-xs space-y-1.5">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = data!.stats.distribution?.[String(star)] ?? 0;
                  const pct = data!.stats.count
                    ? Math.round((count / data!.stats.count) * 100)
                    : 0;
                  return (
                    <div key={star} className="flex items-center gap-2 text-xs">
                      <span className="w-8 text-right text-muted">{star}★</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-6 text-muted">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          {data.reviews.items.length === 0 ? (
            <EmptyState
              title="No reviews yet"
              message="Guests can leave a review after completing a stay at this hotel."
              action={
                <Link
                  href={`/hotels/${hotelId}`}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  View hotel details
                </Link>
              }
            />
          ) : (
            <>
              <div className="space-y-4">
                {data.reviews.items.map((review) => (
                  <article
                    key={review._id}
                    className="rounded-xl border border-border bg-surface p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-foreground">
                          {authorName(review.author)}
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <Stars value={review.rating} />
                          {review.createdAt && (
                            <span className="text-xs text-muted">
                              {formatDay(review.createdAt)}
                            </span>
                          )}
                        </div>
                      </div>
                      <ReviewCardActions
                        reviewId={review._id}
                        authorId={String(review.author?.id ?? '')}
                      />
                    </div>
                    {review.comment && (
                      <p className="mt-3 whitespace-pre-wrap text-sm text-foreground/90">
                        {review.comment}
                      </p>
                    )}
                  </article>
                ))}
              </div>
              <Pagination
                page={data.reviews.page ?? 1}
                totalPages={data.reviews.totalPages ?? 1}
              />
            </>
          )}
        </>
      )}
    </main>
  );
}