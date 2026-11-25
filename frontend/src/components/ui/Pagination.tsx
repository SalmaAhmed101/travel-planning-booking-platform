// Day-0 stub — Owner: M7 (Req: GEN-05)
'use client';

import React from 'react';

export function Pagination({
  page,
  totalPages,
}: {
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  return (
    <div>
      Page {page} of {totalPages}
    </div>
  );
}
