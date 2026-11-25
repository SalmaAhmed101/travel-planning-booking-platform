import React from 'react';
import { requireRole } from '@/lib/session';
import { ModeratorSidebar } from '@/components/layout/ModeratorSidebar';

export default async function ModeratorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole('AIRLINE_MODERATOR', 'HOTEL_MODERATOR');
  const providerType =
    user.role === 'AIRLINE_MODERATOR' ? 'AIRLINE' : 'HOTEL';

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100vh-8rem)] flex-col sm:-mx-6 lg:-mx-8 lg:flex-row">
      <ModeratorSidebar providerType={providerType} />
      <section className="flex-1 p-4 sm:p-6 lg:p-8">{children}</section>
    </div>
  );
}
