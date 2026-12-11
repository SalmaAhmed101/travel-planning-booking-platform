// Owner: M7 (Req: BLG-05, BLG-07, GEN-03, GEN-02, ACC-12). Comments, client side.
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { format } from 'date-fns';
import { ApiError, apiFetch } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import type { Paginated } from '@/lib/types';
import { useSession } from '@/lib/use-session';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/confirm';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { authorName, type BlogAuthor } from './blog-utils';

interface CommentItem {
  _id: string;
  content: string;
  createdAt: string;
  updatedAt?: string;
  author: BlogAuthor;
}

const MAX = 500;

// backend validation message shown under the field (GEN-02)
function fieldMessage(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    const first = e.details?.[0];
    if (first) return Object.values(first.constraints).join(', ');
    return e.message;
  }
  return fallback;
}

function when(iso: string): string {
  try {
    return format(new Date(iso), 'dd MMM yyyy, HH:mm');
  } catch {
    return '';
  }
}

function wasEdited(c: CommentItem): boolean {
  if (!c.updatedAt) return false;
  return new Date(c.updatedAt).getTime() - new Date(c.createdAt).getTime() > 1500;
}

const textareaClass =
  'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40';

export function CommentsSection({ postId }: { postId: string }) {
  const pathname = usePathname();
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useSession();

  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<CommentItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const load = useCallback(
    async (p: number) => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await apiFetch<Paginated<CommentItem>>(
          `/api/posts/${postId}/comments?page=${p}`,
        );
        setData(res);
        setPage(res.page ?? p);
      } catch (e) {
        setLoadError(
          e instanceof ApiError ? e.message : 'Could not load the comments.',
        );
      } finally {
        setLoading(false);
      }
    },
    [postId],
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    const content = text.trim();
    if (!content) {
      setPostError('Write something first.');
      return;
    }
    setPosting(true);
    setPostError(null);
    try {
      await apiFetch(`/api/posts/${postId}/comments`, {
        method: 'POST',
        json: { content },
      });
      setText('');
      toast.success('Comment added.');
      await load(1);
    } catch (err) {
      setPostError(fieldMessage(err, 'Could not add your comment.'));
    } finally {
      setPosting(false);
    }
  }

  async function saveEdit(id: string) {
    const content = editText.trim();
    if (!content) {
      setEditError('A comment cannot be empty.');
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      await apiFetch(`/api/comments/${id}`, {
        method: 'PATCH',
        json: { content },
      });
      setEditingId(null);
      toast.success('Comment updated.');
      await load(page);
    } catch (err) {
      setEditError(fieldMessage(err, 'Could not save your comment.'));
    } finally {
      setSaving(false);
    }
  }

  async function removeComment(id: string) {
    const ok = await confirm({
      title: 'Delete this comment?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/comments/${id}`, { method: 'DELETE' });
      toast.success('Comment deleted.');
      const onlyOneLeft = (data?.items.length ?? 0) <= 1 && page > 1;
      await load(onlyOneLeft ? page - 1 : page);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not delete the comment.',
      );
    }
  }

  // oldest first inside the page (chronological)
  const items = data
    ? [...data.items].sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      )
    : [];

  return (
    <section aria-labelledby="comments-title" className="mt-10">
      <h2 id="comments-title" className="mb-4 text-lg font-semibold text-foreground">
        Comments{data ? ` (${data.total ?? items.length})` : ''}
      </h2>

      {user ? (
        <form onSubmit={addComment} className="mb-6 space-y-2">
          <label htmlFor="new-comment" className="sr-only">
            Write a comment
          </label>
          <textarea
            id="new-comment"
            rows={3}
            maxLength={MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a comment..."
            className={textareaClass}
            aria-invalid={postError ? true : undefined}
          />
          {postError && (
            <p role="alert" className="text-sm text-danger">
              {postError}
            </p>
          )}
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">
              {text.length}/{MAX}
            </span>
            <Button type="submit" size="sm" loading={posting} disabled={!text.trim()}>
              Post comment
            </Button>
          </div>
        </form>
      ) : (
        <p className="mb-6 rounded-lg border border-border bg-surface-muted px-4 py-3 text-sm text-foreground/80">
          <Link
            href={loginHref(pathname)}
            className="font-medium text-primary hover:underline"
          >
            Log in
          </Link>{' '}
          to leave a comment.
        </p>
      )}

      {loading && !data ? (
        <Skeleton lines={4} />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => load(page)} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No comments yet"
          message="Be the first to share your thoughts."
        />
      ) : (
        <>
          <ul className="space-y-4">
            {items.map((c) => {
              const mine = !!user && user.id === c.author?.id;
              const editing = editingId === c._id;
              return (
                <li
                  key={c._id}
                  className="rounded-xl border border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm">
                      {c.author?.id && c.author.fullName ? (
                        <Link
                          href={`/authors/${c.author.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {authorName(c.author)}
                        </Link>
                      ) : (
                        <span className="font-medium text-muted">
                          {authorName(c.author)}
                        </span>
                      )}
                      <span className="ml-2 text-xs text-muted">
                        {when(c.createdAt)}
                        {wasEdited(c) ? ' (edited)' : ''}
                      </span>
                    </p>
                                       {!mine && c.author?.id && (
                      <Link
                        href={`/report?type=comment&id=${c._id}`}
                        className="text-xs text-muted hover:text-danger hover:underline"
                      >
                        Report
                      </Link>
                    )}
                    {mine && !editing && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingId(c._id);
                            setEditText(c.content);
                            setEditError(null);
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeComment(c._id)}
                        >
                          Delete
                        </Button>
                      </div>
                    )}
                  </div>

                  {editing ? (
                    <div className="mt-3 space-y-2">
                      <textarea
                        rows={3}
                        maxLength={MAX}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className={textareaClass}
                        aria-label="Edit your comment"
                      />
                      {editError && (
                        <p role="alert" className="text-sm text-danger">
                          {editError}
                        </p>
                      )}
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          loading={saving}
                          onClick={() => saveEdit(c._id)}
                        >
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground/90">
                      {c.content}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          {(data?.totalPages ?? 1) > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1 || loading}
                onClick={() => load(page - 1)}
              >
                Previous
              </Button>
              <span className="text-sm text-muted">
                Page {page} of {data?.totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= (data?.totalPages ?? 1) || loading}
                onClick={() => load(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}