// Owner: M7 (Req: BLG-06). Like once / unlike; remembers your like after a reload.
'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Heart } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { useSession } from '@/lib/use-session';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/toast';

interface LikeResponse {
  liked: boolean;
  likeCount: number;
}

export function LikeButton({
  postId,
  initialCount,
}: {
  postId: string;
  initialCount: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const { user } = useSession();
  const userId = user?.id;
  const [count, setCount] = useState(initialCount);
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);

  // after a reload, ask the server if I already liked this post
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    apiFetch<LikeResponse>(`/api/posts/${postId}/like`)
      .then((res) => {
        if (cancelled) return;
        setLiked(res.liked);
        setCount(res.likeCount);
      })
      .catch(() => {
        // admins and moderators cannot like: keep the button as it is
      });
    return () => {
      cancelled = true;
    };
  }, [postId, userId]);

  async function toggle() {
    if (!user) {
      router.push(loginHref(pathname));
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<LikeResponse>(`/api/posts/${postId}/like`, {
        method: liked ? 'DELETE' : 'POST',
      });
      setLiked(res.liked);
      setCount(res.likeCount);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setLiked(true);
        toast.success('You already liked this post.');
      } else if (e instanceof ApiError && e.status === 404 && liked) {
        setLiked(false);
      } else {
        toast.error(
          e instanceof ApiError ? e.message : 'Could not update your like.',
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      variant={liked ? 'primary' : 'secondary'}
      size="sm"
      loading={busy}
      onClick={toggle}
      aria-pressed={liked}
    >
      <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
      {liked ? 'Liked' : 'Like'} &middot; {count}
    </Button>
  );
}