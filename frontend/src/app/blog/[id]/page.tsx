// Owner: M7 (Req: BLG-02, BLG-05, BLG-06, BLG-07). ISR + metadata, likes/comments client.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import { Badge } from '@/components/ui/Badge';
import {
  authorName,
  BlogPost,
  excerptOf,
  formatDay,
  imageId,
} from '@/features/community/blog-utils';
import { CommentsSection } from '@/features/community/CommentsSection';
import { LikeButton } from '@/features/community/LikeButton';
import { PostOwnerActions } from '@/features/community/PostOwnerActions';

export const revalidate = 60;

async function loadPost(id: string): Promise<BlogPost | null> {
  try {
    return await serverFetch<BlogPost>(`/api/posts/${id}`, { revalidate: 60 });
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) {
      return null;
    }
    throw e;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = await loadPost(id);
  if (!post) return { title: 'Post not found' };
  return {
    title: post.title,
    description: excerptOf(post.content, 150),
  };
}

export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = await loadPost(id);
  if (!post) notFound();

  const when = formatDay(post.publishedAt ?? post.createdAt);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <p className="mb-4 text-sm">
        <Link href="/blog" className="text-primary hover:underline">
          &larr; All posts
        </Link>
      </p>

      <article>
        <h1 className="text-3xl font-semibold text-foreground">{post.title}</h1>

        <p className="mt-2 text-sm text-muted">
          By{' '}
          {post.author?.id ? (
            <Link
              href={`/authors/${post.author.id}`}
              className="font-medium text-primary hover:underline"
            >
              {authorName(post.author)}
            </Link>
          ) : (
            authorName(post.author)
          )}
          {when && <> &middot; {when}</>}
        </p>

        {post.images?.length > 0 && (
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {post.images.map((img) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={imageId(img)}
                src={img.url}
                alt=""
                className="h-56 w-full rounded-xl object-cover"
              />
            ))}
          </div>
        )}

        <div className="mt-6 whitespace-pre-wrap break-words text-base leading-7 text-foreground/90">
          {post.content}
        </div>

        {post.tags?.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <Link key={tag} href={`/blog/tags/${encodeURIComponent(tag)}`}>
                <Badge variant="primary">#{tag}</Badge>
              </Link>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <LikeButton postId={post._id} initialCount={post.likeCount ?? 0} />
          <PostOwnerActions postId={post._id} authorId={post.author?.id} />
        </div>
      </article>

      <CommentsSection postId={post._id} />
    </main>
  );
}