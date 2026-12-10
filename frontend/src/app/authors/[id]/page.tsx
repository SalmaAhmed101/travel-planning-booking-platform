// Owner: M7 (Req: BLG-12). ISR + metadata: public author profile, posts, and itineraries.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Calendar, Compass } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { PostList } from '@/features/community/PostList';
import { authorName, formatDay } from '@/features/community/blog-utils';
import type { AuthorPageResponse } from '@/features/community/review-types';

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  try {
    const data = await serverFetch<AuthorPageResponse>(
      `/api/authors/${id}?page=1`,
      { revalidate: 60 },
    );
    const name = authorName(data.author);
    return {
      title: `${name} — Author`,
      description: `Published travel stories and public itineraries by ${name}.`,
    };
  } catch {
    return { title: 'Author' };
  }
}

export default async function AuthorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  let data: AuthorPageResponse | null = null;
  let errorMessage: string | null = null;
  try {
    data = await serverFetch<AuthorPageResponse>(
      `/api/authors/${id}?page=${page}`,
      { revalidate: 60 },
    );
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      notFound();
    }
    errorMessage =
      e instanceof ApiError ? e.message : 'Could not load author profile.';
  }

  if (errorMessage || !data) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <div className="space-y-4">
          <ErrorState message={errorMessage ?? 'Something went wrong.'} />
          <div className="text-center">
            <Link
              href={`/authors/${id}`}
              className="text-sm font-medium text-primary hover:underline"
            >
              Try again
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const name = authorName(data.author);
  const joined = formatDay(data.author.joinDate);
  const itineraries = data.itineraries ?? [];

  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-4 py-8">
      <div>
        <p className="mb-2 text-sm">
          <Link href="/blog" className="text-primary hover:underline">
            &larr; All blog posts
          </Link>
        </p>
        <Card>
          <h1 className="text-2xl font-semibold text-foreground">{name}</h1>
          {joined && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted">
              <Calendar className="h-4 w-4" aria-hidden="true" />
              Joined {joined}
            </p>
          )}
        </Card>
      </div>

      <section aria-labelledby="author-itineraries-heading" className="space-y-3">
        <h2
          id="author-itineraries-heading"
          className="text-lg font-semibold text-foreground"
        >
          Public itineraries ({itineraries.length})
        </h2>
        {itineraries.length === 0 ? (
          <EmptyState
            title="No public itineraries"
            message="This traveler hasn't shared any public itineraries yet."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {itineraries.map((it) => (
              <Link
                key={it.id}
                href={`/explore/itineraries/${it.id}`}
                className="block rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-surface-muted/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-foreground">{it.title}</p>
                  <Compass
                    className="h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1 text-xs text-muted">
                  {it.daysCount} {it.daysCount === 1 ? 'day' : 'days'}
                  {it.startDate ? ` · Starts ${formatDay(it.startDate) || it.startDate}` : ''}
                </p>
                {it.countries.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {it.countries.map((code) => (
                      <Badge key={code} variant="primary">
                        {code}
                      </Badge>
                    ))}
                  </div>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="author-posts-heading" className="space-y-3">
        <h2
          id="author-posts-heading"
          className="text-lg font-semibold text-foreground"
        >
          Published posts ({data.posts.total ?? 0})
        </h2>
        <PostList
          data={data.posts}
          emptyTitle="No published posts"
          emptyMessage="This author hasn't published any blog posts yet."
        />
      </section>
    </main>
  );
}