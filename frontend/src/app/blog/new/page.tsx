// Owner: M7 (Req: BLG-01, BLG-08, BLG-10). Dynamic SSR + client editor.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth-redirect';
import { getSession } from '@/lib/session';
import { Card } from '@/components/ui/Card';
import { PostEditor } from '@/features/community/PostEditor';

export const dynamic = 'force-dynamic';

export default async function NewBlogPostPage() {
  const session = await getSession();
  if (!session) {
    redirect(loginHref('/blog/new'));
  }
  if (session.role !== 'REGISTERED_USER') {
    redirect('/forbidden');
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <p className="mb-2 text-sm">
        <Link href="/blog" className="text-primary hover:underline">
          &larr; Back to blog
        </Link>
      </p>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">
        Write a new post
      </h1>
      <Card>
        <PostEditor mode="create" />
      </Card>
    </main>
  );
}