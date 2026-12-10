// Owner: M7 (Req: BLG-09). Search box, keeps the current tag filter.
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function BlogSearchForm({
  initialQuery,
  tag,
}: {
  initialQuery: string;
  tag?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (value.trim()) params.set('q', value.trim());
    if (tag) params.set('tag', tag);
    const qs = params.toString();
    router.push(qs ? `/blog?${qs}` : '/blog');
  }

  return (
    <form onSubmit={submit} className="flex gap-2" role="search">
      <label htmlFor="blog-search" className="sr-only">
        Search posts
      </label>
      <input
        id="blog-search"
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={100}
        placeholder="Search by title, tag or author..."
        className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40"
      />
      <Button type="submit">
        <Search className="h-4 w-4" />
        Search
      </Button>
    </form>
  );
}