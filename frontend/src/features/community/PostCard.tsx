// Owner: M7 (Req: BLG-02, BLG-08). Server-friendly card, no client code.
import Link from 'next/link';
import { Heart, MessageCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import {
  authorName,
  BlogPost,
  excerptOf,
  formatDay,
} from './blog-utils';

export function PostCard({
  post,
  showStatus = false,
}: {
  post: BlogPost;
  showStatus?: boolean;
}) {
  const image = post.images?.[0]?.url;
  const when = formatDay(post.publishedAt ?? post.createdAt);

  return (
    <article className="flex gap-4 rounded-xl border border-border bg-surface p-4">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          className="hidden h-24 w-32 shrink-0 rounded-lg object-cover sm:block"
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-foreground">
            <Link href={`/blog/${post._id}`} className="hover:underline">
              {post.title}
            </Link>
          </h2>
          {showStatus && (
            <Badge variant={post.status === 'PUBLISHED' ? 'success' : 'warning'}>
              {post.status === 'PUBLISHED' ? 'Published' : 'Draft'}
            </Badge>
          )}
          {post.isHidden && <Badge variant="danger">Hidden</Badge>}
        </div>

        <p className="mt-1 text-xs text-muted">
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

        <p className="mt-2 text-sm text-foreground/80">
          {excerptOf(post.content)}
        </p>

        {post.tags?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <Link key={tag} href={`/blog/tags/${encodeURIComponent(tag)}`}>
                <Badge variant="primary">#{tag}</Badge>
              </Link>
            ))}
          </div>
        )}

        <div className="mt-3 flex items-center gap-4 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Heart className="h-3.5 w-3.5" /> {post.likeCount ?? 0}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="h-3.5 w-3.5" /> {post.commentCount ?? 0}
          </span>
        </div>
      </div>
    </article>
  );
}