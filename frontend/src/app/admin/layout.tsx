import React from 'react';
import { requireRole } from '@/lib/session';
import { AdminSidebar } from '@/components/layout/AdminSidebar';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireRole('ADMIN');

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100vh-8rem)] flex-col sm:-mx-6 lg:-mx-8 lg:flex-row">
      <AdminSidebar />
      <section className="flex-1 p-4 sm:p-6 lg:p-8">{children}</section>
    </div>
  );
}
