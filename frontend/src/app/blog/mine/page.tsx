
// Owner: M7 (Req: BLG-03). Dynamic SSR: my posts including drafts.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { getSession } from '@/lib/session';
import { serverFetch } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import { ErrorState } from '@/components/ui/feedback';
import type { BlogPost } from '@/features/community/blog-utils';
import { PostList } from '@/features/community/PostList';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'My Posts',
};

const linkButton =
  'inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-medium';

const TABS = [
  { label: 'All', value: '' },
  { label: 'Published', value: 'PUBLISHED' },
  { label: 'Drafts', value: 'DRAFT' },
];

export default async function MyPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; status?: string }>;
}) {
  const session = await getSession();

  if (!session) {
    redirect(loginHref('/blog/mine'));
  }

  if (session.role !== 'REGISTERED_USER') {
    redirect('/forbidden');
  }

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = (sp.status ?? '').toUpperCase();

  const validStatus =
    status === 'DRAFT' || status === 'PUBLISHED' ? status : '';

  const qs = new URLSearchParams();
  qs.set('page', String(page));

  if (validStatus) {
    qs.set('status', validStatus);
  }

  const here = `/blog/mine${
    validStatus || page > 1 ? `?${qs.toString()}` : ''
  }`;

  let data: Paginated<BlogPost> | null = null;
  let errorMessage: string | null = null;

  try {
    data = await serverFetch<Paginated<BlogPost>>(
      `/api/posts/mine?${qs.toString()}`,
    );
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) {
        redirect(loginHref(here));
      }

      if (e.status === 403) {
        redirect('/forbidden');
      }

      errorMessage = e.message;
    } else {
      errorMessage = 'Could not load your posts.';
    }
  }

  const tabClass = (active: boolean) =>
    `inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium transition-colors ${
      active
        ? 'bg-primary text-primary-foreground'
        : 'border border-border bg-surface text-secondary-foreground hover:bg-surface-muted'
    }`;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="mb-1 text-sm">
            <Link href="/blog" className="text-primary hover:underline">
              &larr; All posts
            </Link>
          </p>

          <h1 className="text-2xl font-semibold text-foreground">
            My posts
          </h1>
        </div>

        <Link
          href="/blog/new"
          className={`${linkButton} bg-primary text-primary-foreground hover:bg-primary-hover`}
        >
          Write a post
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.label}
            href={
              tab.value
                ? `/blog/mine?status=${tab.value}`
                : '/blog/mine'
            }
            className={tabClass(validStatus === tab.value)}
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
          emptyMessage="Write your first travel story or save a draft for later."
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
