// Owner: M7 (Req: BLG-08). Dynamic SSR: posts with one tag.
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import { ErrorState } from '@/components/ui/feedback';
import type { BlogPost } from '@/features/community/blog-utils';
import { PostList } from '@/features/community/PostList';

function readTag(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  return { title: `#${readTag(tag)} posts` };
}

export default async function TagPage({
  params,
  searchParams,
}: {
  params: Promise<{ tag: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { tag: rawTag } = await params;
  const { page: pageParam } = await searchParams;
  const tag = readTag(rawTag);
  const page = Math.max(1, Number(pageParam) || 1);

  let data: Paginated<BlogPost> | null = null;
  let errorMessage: string | null = null;
  try {
    data = await serverFetch<Paginated<BlogPost>>(
      `/api/tags/${encodeURIComponent(tag)}/posts?page=${page}`,
      { auth: false },
    );
  } catch (e) {
    errorMessage =
      e instanceof ApiError ? e.message : 'Could not load the posts.';
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <p className="mb-2 text-sm">
        <Link href="/blog" className="text-primary hover:underline">
          &larr; All posts
        </Link>
      </p>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">
        Posts tagged #{tag}
      </h1>

      {errorMessage || !data ? (
        <div className="space-y-4">
          <ErrorState message={errorMessage ?? 'Something went wrong.'} />
          <div className="text-center">
            <Link
              href={`/blog/tags/${encodeURIComponent(tag)}`}
              className="text-sm font-medium text-primary hover:underline"
            >
              Try again
            </Link>
          </div>
        </div>
      ) : (
        <PostList
          data={data}
          emptyTitle="No posts with this tag"
          emptyMessage="Try another tag or browse all posts."
          emptyAction={
            <Link
              href="/blog"
              className="text-sm font-medium text-primary hover:underline"
            >
              Show all posts
            </Link>
          }
        />
      )}
    </main>
  );
}