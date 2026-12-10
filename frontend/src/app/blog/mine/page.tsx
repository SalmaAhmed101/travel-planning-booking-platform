// Owner: M7 (Req: BLG-03). Dynamic SSR: my posts including drafts.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { serverFetch } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import { ErrorState } from '@/components/ui/feedback';
import type { BlogPost } from '@/features/community/blog-utils';
import { PostList } from '@/features/community/PostList';

export const metadata = { title: 'My posts' };

const TABS = [
  { label: 'All', value: '' },
  { label: 'Drafts', value: 'DRAFT' },
  { label: 'Published', value: 'PUBLISHED' },
];

export default async function MyPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = (sp.status ?? '').toUpperCase();
  const validStatus = status === 'DRAFT' || status === 'PUBLISHED' ? status : '';

  const qs = new URLSearchParams();
  qs.set('page', String(page));
  if (validStatus) qs.set('status', validStatus);

  const here = `/blog/mine${validStatus || page > 1 ? `?${qs}` : ''}`;

  let data: Paginated<BlogPost> | null = null;
  let errorMessage: string | null = null;
  try {
    data = await serverFetch<Paginated<BlogPost>>(`/api/posts/mine?${qs}`);
  } catch (e) {
    // expired cookie: the login page restores the session and returns here
    if (e instanceof ApiError && e.status === 401) redirect(loginHref(here));
    if (e instanceof ApiError && e.status === 403) redirect('/forbidden');
    errorMessage =
      e instanceof ApiError ? e.message : 'Could not load your posts.';
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-foreground">My posts</h1>
        <Link
          href="/blog/new"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          Write a post
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.label}
            href={tab.value ? `/blog/mine?status=${tab.value}` : '/blog/mine'}
            className={`rounded-full border px-3 py-1 text-sm ${
              validStatus === tab.value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-surface text-secondary-foreground hover:bg-surface-muted'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {errorMessage || !data ? (
        <div className="space-y-4">
          <ErrorState message={errorMessage ?? 'Something went wrong.'} />
          <div className="text-center">
            <Link
              href={here}
              className="text-sm font-medium text-primary hover:underline"
            >
              Try again
            </Link>
          </div>
        </div>
      ) : (
        <PostList
          data={data}
          showStatus
          emptyTitle={
            validStatus === 'DRAFT'
              ? 'No drafts'
              : validStatus === 'PUBLISHED'
                ? 'No published posts'
                : 'You have no posts yet'
          }
          emptyMessage="Write your first travel story."
          emptyAction={
            <Link
              href="/blog/new"
              className="text-sm font-medium text-primary hover:underline"
            >
              Write a post
            </Link>
          }
        />
      )}
    </main>
  );
}