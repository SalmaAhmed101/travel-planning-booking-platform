// Owner: M7 (Req: GEN-01). Dynamic SSR + client list.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { serverFetch } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import { ErrorState } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/Pagination';
import { NotificationList } from '@/features/notifications/NotificationList';
import type { AppNotification } from '@/features/notifications/notification-utils';

export const metadata = { title: 'Notifications' };

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);

  let data: Paginated<AppNotification> | null = null;
  let errorMessage: string | null = null;

  try {
    data = await serverFetch<Paginated<AppNotification>>(
      `/api/notifications?page=${page}`,
    );
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      redirect(loginHref(page > 1 ? `/notifications?page=${page}` : '/notifications'));
    }
    errorMessage =
      e instanceof ApiError ? e.message : 'Could not load your notifications.';
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-semibold text-foreground">
        Notifications
      </h1>

      {errorMessage || !data ? (
        <div className="space-y-4">
          <ErrorState message={errorMessage ?? 'Something went wrong.'} />
          <div className="text-center">
            <Link
              href={page > 1 ? `/notifications?page=${page}` : '/notifications'}
              className="text-sm font-medium text-primary hover:underline"
            >
              Try again
            </Link>
          </div>
        </div>
      ) : (
        <>
          <NotificationList key={page} initialItems={data.items ?? []} />
          <Pagination page={data.page ?? page} totalPages={data.totalPages ?? 1} />
        </>
      )}
    </main>
  );
}