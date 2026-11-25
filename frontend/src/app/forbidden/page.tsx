import Link from 'next/link';
import { ROUTES } from '@/lib/nav';

export default function ForbiddenPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-4 py-20 text-center">
      <p className="text-xs font-semibold uppercase tracking-widest text-warning">
        403 — Access Denied
      </p>
      <h1 className="text-2xl font-semibold text-foreground">
        You don&apos;t have permission to view this page
      </h1>
      <p className="text-sm text-muted">
        Your current account role does not allow access to this section.
      </p>
      <Link
        href={ROUTES.home}
        className="mt-2 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
      >
        Return Home
      </Link>
    </div>
  );
}
