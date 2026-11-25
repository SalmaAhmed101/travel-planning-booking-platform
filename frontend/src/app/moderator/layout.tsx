import React from 'react';
import { requireRole } from '@/lib/session';
import { ModeratorSidebar } from '@/components/layout/ModeratorSidebar';
import { ProviderType } from '@/lib/types';

export default async function ModeratorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole('AIRLINE_MODERATOR', 'HOTEL_MODERATOR');
  const providerType: ProviderType =
    user.role === 'AIRLINE_MODERATOR' ? 'airline' : 'hotel';

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col lg:flex-row">
      <ModeratorSidebar providerType={providerType} />
      <section className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</section>
    </div>
  );
}
