// Owner: M7 (Req: BLG-02, BLG-08, BLG-09). Dynamic SSR.
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { getSession } from '@/lib/session';
import { serverFetch } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import { ErrorState } from '@/components/ui/feedback';
import { BlogSearchForm } from '@/features/community/BlogSearchForm';
import type { BlogPost } from '@/features/community/blog-utils';
import { PostList } from '@/features/community/PostList';

export const metadata = {
  title: 'Blog',
  description: 'Travel stories, tips and itineraries from our community.',
};

const linkButton =
  'inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-medium';

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; tag?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? '').trim();
  const tag = (sp.tag ?? '').trim();

  const session = await getSession();

  const qs = new URLSearchParams();
  qs.set('page', String(page));
  if (q) qs.set('q', q);
  if (tag) qs.set('tag', tag);

  let data: Paginated<BlogPost> | null = null;
  let errorMessage: string | null = null;
  try {
    data = await serverFetch<Paginated<BlogPost>>(`/api/posts?${qs}`, {
      auth: false,
    });
  } catch (e) {
    errorMessage =
      e instanceof ApiError ? e.message : 'Could not load the blog posts.';
  }

  const retryHref = `/blog?${qs}`;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-foreground">Blog</h1>
        <div className="flex gap-2">
          {session && (
            <Link
              href="/blog/mine"
              className={`${linkButton} border border-border bg-surface text-secondary-foreground hover:bg-surface-muted`}
            >
              My posts
            </Link>
          )}
          <Link
            href={session ? '/blog/new' : loginHref('/blog/new')}
            className={`${linkButton} bg-primary text-primary-foreground hover:bg-primary-hover`}
          >
            Write a post
          </Link>
        </div>
      </div>

      <div className="mb-4">
        <BlogSearchForm initialQuery={q} tag={tag || undefined} />
      </div>

      {tag && (
        <p className="mb-4 text-sm text-muted">
          Showing posts tagged <strong>#{tag}</strong>.{' '}
          <Link
            href={q ? `/blog?q=${encodeURIComponent(q)}` : '/blog'}
            className="font-medium text-primary hover:underline"
          >
            Clear filter
          </Link>
        </p>
      )}

      {q && (
        <p className="mb-4 text-sm text-muted">
          Results for <strong>&ldquo;{q}&rdquo;</strong>, most popular first.
        </p>
      )}

      {errorMessage || !data ? (
        <div className="space-y-4">
          <ErrorState message={errorMessage ?? 'Something went wrong.'} />
          <div className="text-center">
            <Link
              href={retryHref}
              className="text-sm font-medium text-primary hover:underline"
            >
              Try again
            </Link>
          </div>
        </div>
      ) : (
        <PostList
          data={data}
          emptyTitle={q || tag ? 'No posts found' : 'No posts yet'}
          emptyMessage={
            q || tag
              ? 'Try different words or clear the filters.'
              : 'Be the first to share a travel story.'
          }
          emptyAction={
            q || tag ? (
              <Link
                href="/blog"
                className="text-sm font-medium text-primary hover:underline"
              >
                Show all posts
              </Link>
            ) : undefined
          }
        />
      )}
    </main>
  );
}