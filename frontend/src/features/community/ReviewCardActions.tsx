// Owner: M7 (Req: HTL-23, GEN-03, GEN-09). Edit/delete for author, Report for others.
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api';
import { useSession } from '@/lib/use-session';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';

export function ReviewCardActions({
  reviewId,
  authorId,
}: {
  reviewId: string;
  authorId: string;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const { user, loading } = useSession();

  if (loading) return null;

  if (!user || user.id !== authorId) {
    return (
      <Link
        href={`/report?type=review&id=${reviewId}`}
        className="text-xs text-muted hover:text-danger hover:underline"
      >
        Report
      </Link>
    );
  }

  async function remove() {
    const ok = await confirm({
      title: 'Delete this review?',
      message: 'Your rating and review will be permanently removed.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;

    try {
      await apiFetch(`/api/reviews/${reviewId}`, { method: 'DELETE' });
      toast.success('Review deleted.');
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not delete review.',
      );
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href={`/reviews/${reviewId}/edit`}
        className="inline-flex h-8 items-center rounded-lg border border-border bg-surface px-3 text-xs font-medium text-secondary-foreground hover:bg-surface-muted"
      >
        Edit
      </Link>
      <Button type="button" variant="danger" size="sm" onClick={remove}>
        Delete
      </Button>
    </div>
  );
}