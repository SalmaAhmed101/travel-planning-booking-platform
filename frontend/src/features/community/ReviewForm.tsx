// Owner: M7 (Req: HTL-23, GEN-02, GEN-03, GEN-16). Create/edit hotel review form.
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Star } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { ApiError, apiFetch } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { TextArea } from '@/components/ui/TextArea';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import type { HotelReview } from './review-types';

const MAX_COMMENT = 1000;

const reviewSchema = z.object({
  rating: z.number().int().min(1, 'Pick a rating from 1 to 5.').max(5),
  comment: z
    .string()
    .max(MAX_COMMENT, `Review must be ${MAX_COMMENT} characters or fewer.`),
});

type ReviewValues = z.infer<typeof reviewSchema>;

export function ReviewForm({
  mode,
  bookingId,
  initialReview,
}: {
  mode: 'create' | 'edit';
  bookingId?: string;
  initialReview?: HotelReview;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);

  const form = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: {
      rating: initialReview?.rating ?? 5,
      comment: initialReview?.comment ?? '',
    },
  });

  const rating = useWatch({ control: form.control, name: 'rating' }) ?? 5;
  const commentLen =
    (useWatch({ control: form.control, name: 'comment' }) ?? '').length;
  const { errors, isSubmitting } = form.formState;

  async function onSubmit(values: ReviewValues) {
    form.clearErrors('root');
    try {
      if (mode === 'create') {
        if (!bookingId) {
          form.setError('root', {
            type: 'manual',
            message: 'Missing booking reference.',
          });
          return;
        }
        const created = await apiFetch<HotelReview>(
          `/api/hotel-bookings/${bookingId}/review`,
          {
            method: 'POST',
            json: {
              rating: values.rating,
              comment: values.comment.trim(),
            },
          },
        );
        toast.success('Review submitted!');
        router.push(`/reviews/hotel/${created.hotelId}`);
        router.refresh();
        return;
      }

      if (initialReview) {
        await apiFetch<HotelReview>(`/api/reviews/${initialReview._id}`, {
          method: 'PATCH',
          json: {
            rating: values.rating,
            comment: values.comment.trim(),
          },
        });
        toast.success('Review updated!');
        router.push(`/reviews/hotel/${initialReview.hotelId}`);
        router.refresh();
      }
    } catch (err) {
      setFieldErrors(form, err);
      toast.error(
        err instanceof ApiError ? err.message : 'Could not save review.',
      );
    }
  }

  async function handleDelete() {
    if (!initialReview) return;
    const ok = await confirm({
      title: 'Delete this review?',
      message: 'Your rating and review will be permanently removed.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;

    setDeleting(true);
    try {
      await apiFetch(`/api/reviews/${initialReview._id}`, {
        method: 'DELETE',
      });
      toast.success('Review deleted.');
      router.push(`/reviews/hotel/${initialReview.hotelId}`);
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not delete review.',
      );
      setDeleting(false);
    }
  }

  const busy = isSubmitting || deleting;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
      {initialReview?.isHidden && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <Badge variant="danger">Hidden</Badge>
          <span>
            This review was hidden by a moderator and is not shown publicly.
          </span>
        </div>
      )}

      {errors.root?.message && (
        <p
          role="alert"
          className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          {errors.root.message}
        </p>
      )}

      <FormField label="Rating" required error={errors.rating?.message}>
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= rating;
            return (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={rating === star}
                aria-label={`${star} star${star === 1 ? '' : 's'}`}
                disabled={busy}
                onClick={() => form.setValue('rating', star, { shouldValidate: true })}
                className="rounded-md p-1.5 transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Star
                  className={
                    active
                      ? 'h-6 w-6 fill-amber-400 text-amber-500'
                      : 'h-6 w-6 text-muted'
                  }
                />
              </button>
            );
          })}
          <span className="ml-2 text-sm font-medium text-foreground">
            {rating} / 5
          </span>
        </div>
      </FormField>

      <div>
        <FormField
          label="Your review"
          htmlFor="review-comment"
          error={errors.comment?.message}
          hint="Optional, up to 1,000 characters."
        >
          <TextArea
            id="review-comment"
            rows={5}
            maxLength={MAX_COMMENT}
            placeholder="How were the room, cleanliness, location, and staff?"
            hasError={!!errors.comment}
            {...form.register('comment')}
          />
        </FormField>
        <p className="mt-1 text-right text-xs text-muted">
          {commentLen} / {MAX_COMMENT}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" loading={isSubmitting} disabled={busy}>
            {mode === 'create' ? 'Submit review' : 'Save changes'}
          </Button>
          <Link
            href={
              initialReview
                ? `/reviews/hotel/${initialReview.hotelId}`
                : bookingId
                  ? `/bookings/hotels/${bookingId}`
                  : '/bookings?tab=hotels'
            }
            className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground"
          >
            Cancel
          </Link>
        </div>

        {mode === 'edit' && initialReview && (
          <Button
            type="button"
            variant="danger"
            loading={deleting}
            disabled={busy}
            onClick={() => void handleDelete()}
          >
            Delete review
          </Button>
        )}
      </div>
    </form>
  );
}