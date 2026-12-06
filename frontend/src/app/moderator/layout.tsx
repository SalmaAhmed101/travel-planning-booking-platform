// Owner: M1 (Req: ACC-11, GEN-14)
import React from 'react';
import { requireRole } from '@/lib/session';
import { ModeratorSidebar } from '@/components/layout/ModeratorSidebar';
import { SessionHydrator } from '@/components/layout/SessionHydrator';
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
    <div className="-mx-4 -my-6 flex min-h-[calc(100vh-8rem)] flex-col sm:-mx-6 lg:-mx-8 lg:flex-row">
      <SessionHydrator user={user} />
      <ModeratorSidebar providerType={providerType} />
      <section className="flex-1 p-4 sm:p-6 lg:p-8">{children}</section>
    </div>
  );
}