// Owner: M7 (Req: BLG-02, GEN-04, GEN-05). List + empty state + pagination.
import React from 'react';
import type { Paginated } from '@/lib/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import type { BlogPost } from './blog-utils';
import { PostCard } from './PostCard';

export function PostList({
  data,
  emptyTitle,
  emptyMessage,
  emptyAction,
  showStatus = false,
}: {
  data: Paginated<BlogPost>;
  emptyTitle: string;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  showStatus?: boolean;
}) {
  if (!data.items || data.items.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        message={emptyMessage}
        action={emptyAction}
      />
    );
  }
  return (
    <>
      <div className="space-y-4">
        {data.items.map((post) => (
          <PostCard key={post._id} post={post} showStatus={showStatus} />
        ))}
      </div>
      <Pagination page={data.page ?? 1} totalPages={data.totalPages ?? 1} />
    </>
  );
}