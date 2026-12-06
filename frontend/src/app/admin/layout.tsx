// Owner: M1 (Req: ACC-11, GEN-14)
import React from 'react';
import { requireRole } from '@/lib/session';
import { AdminSidebar } from '@/components/layout/AdminSidebar';
import { SessionHydrator } from '@/components/layout/SessionHydrator';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole('ADMIN');

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100vh-8rem)] flex-col sm:-mx-6 lg:-mx-8 lg:flex-row">
      <SessionHydrator user={user} />
      <AdminSidebar />
      <section className="flex-1 p-4 sm:p-6 lg:p-8">{children}</section>
    </div>
  );
}
