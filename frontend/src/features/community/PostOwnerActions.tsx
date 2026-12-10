// Owner: M7 (Req: BLG-04, GEN-03, GEN-09). Edit/delete for the author, Report for others.
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api';
import { useSession } from '@/lib/use-session';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';

export function PostOwnerActions({
  postId,
  authorId,
}: {
  postId: string;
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
        href={`/report?type=post&id=${postId}`}
        className="text-sm text-muted hover:text-danger hover:underline"
      >
        Report this post
      </Link>
    );
  }

  async function remove() {
    const ok = await confirm({
      title: 'Delete this post?',
      message:
        'The post, its comments and its likes will be removed. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/posts/${postId}`, { method: 'DELETE' });
      toast.success('Post deleted.');
      router.push('/blog/mine');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not delete.');
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href={`/blog/${postId}/edit`}
        className="inline-flex h-8 items-center rounded-lg border border-border bg-surface px-3 text-xs font-medium text-secondary-foreground hover:bg-surface-muted"
      >
        Edit
      </Link>
      <Button variant="danger" size="sm" onClick={remove}>
        Delete
      </Button>
    </div>
  );
}