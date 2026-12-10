// Owner: M7 (Req: GEN-05). Props are frozen: { page, totalPages }.
'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

function buildHref(
  pathname: string,
  searchParams: URLSearchParams,
  page: number,
) {
  const params = new URLSearchParams(searchParams.toString());
  if (page <= 1) params.delete('page');
  else params.set('page', String(page));
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

// 1 ... 4 5 [6] 7 8 ... 20
function visiblePages(page: number, totalPages: number): (number | 'gap')[] {
  const wanted = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...wanted]
    .filter((p) => p >= 1 && p <= totalPages)
    .sort((a, b) => a - b);
  const result: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) result.push('gap');
    result.push(p);
  });
  return result;
}

const base =
  'inline-flex min-w-9 items-center justify-center rounded-md border px-3 py-1.5 text-sm';
const normal = `${base} border-gray-300 bg-white text-gray-700 hover:bg-gray-100`;
const current = `${base} border-gray-900 bg-gray-900 font-semibold text-white`;
const disabled = `${base} cursor-not-allowed border-gray-200 bg-gray-50 text-gray-400`;

function PaginationInner({
  page,
  totalPages,
}: {
  page: number;
  totalPages: number;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  if (totalPages <= 1) return null;

  const safePage = Math.min(Math.max(page, 1), totalPages);
  const href = (p: number) => buildHref(pathname, searchParams, p);

  return (
    <nav
      aria-label="Pagination"
      className="mt-6 flex flex-wrap items-center justify-center gap-2"
    >
      {safePage > 1 ? (
        <Link href={href(safePage - 1)} className={normal}>
          Previous
        </Link>
      ) : (
        <span className={disabled}>Previous</span>
      )}

      {visiblePages(safePage, totalPages).map((p, i) =>
        p === 'gap' ? (
          <span key={`gap-${i}`} className="px-1 text-gray-500">
            ...
          </span>
        ) : p === safePage ? (
          <span key={p} aria-current="page" className={current}>
            {p}
          </span>
        ) : (
          <Link key={p} href={href(p)} className={normal}>
            {p}
          </Link>
        ),
      )}

      {safePage < totalPages ? (
        <Link href={href(safePage + 1)} className={normal}>
          Next
        </Link>
      ) : (
        <span className={disabled}>Next</span>
      )}
    </nav>
  );
}

export function Pagination({
  page,
  totalPages,
}: {
  page: number;
  totalPages: number;
}) {
  return (
    <Suspense fallback={null}>
      <PaginationInner page={page} totalPages={totalPages} />
    </Suspense>
  );
}