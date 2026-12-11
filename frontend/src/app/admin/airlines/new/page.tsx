import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { ROUTES } from '@/lib/nav';
import { requireRole } from '@/lib/session';
import { CreateAirlineForm } from './CreateAirlineForm';

export const metadata: Metadata = {
  title: 'Create airline | Safarny',
  robots: { index: false, follow: false },
};

export default async function CreateAirlinePage() {
  await requireRole('ADMIN');

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-5">
      <Link
        href={ROUTES.adminAnalytics}
        className="inline-flex min-h-10 items-center gap-2 rounded text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to admin analytics
      </Link>
      <header className="rounded-2xl bg-petrol bg-linear-to-r from-petrol to-primary px-5 py-6 text-primary-foreground sm:px-7">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Create airline</h1>
        <p className="mt-1 text-sm text-primary-foreground/85">
          Add the name, code, and optional logo for a new airline profile.
        </p>
      </header>
      <CreateAirlineForm />
    </div>
  );
}
