// Owner: M7 (Req: BLG-04, BLG-08, BLG-10). Dynamic SSR + client editor.
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { serverFetch } from '@/lib/server-api';
import { getSession } from '@/lib/session';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/feedback';
import { PostEditor } from '@/features/community/PostEditor';
import type { BlogPost } from '@/features/community/blog-utils';

export const dynamic = 'force-dynamic';

export default async function EditBlogPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  if (!session) {
    redirect(loginHref(`/blog/${id}/edit`));
  }
  if (session.role !== 'REGISTERED_USER') {
    redirect('/forbidden');
  }

  let post: BlogPost | null = null;
  let errorMessage: string | null = null;
  try {
    post = await serverFetch<BlogPost>(`/api/posts/${id}`);
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 404) notFound();
      if (e.status === 401) redirect(loginHref(`/blog/${id}/edit`));
      if (e.status === 403) redirect('/forbidden');
      errorMessage = e.message;
    } else {
      errorMessage = 'Could not load this post.';
    }
  }

  if (post && String(post.author?.id) !== String(session.id)) {
    redirect('/forbidden');
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <p className="mb-2 text-sm">
        <Link href={`/blog/${id}`} className="text-primary hover:underline">
          &larr; Back to post
        </Link>
      </p>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">
        Edit post
      </h1>

      {errorMessage || !post ? (
        <div className="space-y-4">
          <ErrorState message={errorMessage ?? 'Something went wrong.'} />
          <div className="text-center">
            <Link
              href={`/blog/${id}/edit`}
              className="text-sm font-medium text-primary hover:underline"
            >
              Try again
            </Link>
          </div>
        </div>
      ) : (
        <Card>
          <PostEditor mode="edit" initialPost={post} />
        </Card>
      )}
    </main>
  );
}