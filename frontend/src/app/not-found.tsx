import Link from 'next/link';
import { ROUTES } from '@/lib/nav';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-4 py-20 text-center">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        404 — Not Found
      </p>
      <h1 className="text-2xl font-semibold text-foreground">
        We couldn&apos;t find that page
      </h1>
      <p className="text-sm text-muted">
        The link may be broken or the page may have been moved.
      </p>
      <Link
        href={ROUTES.home}
        className="mt-2 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
      >
        Back to Home
      </Link>
    </div>
  );
}
