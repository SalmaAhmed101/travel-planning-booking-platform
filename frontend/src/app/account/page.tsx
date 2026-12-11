// Owner: M2 (Req: ACC-09, ACC-12, ACC-11)
// Dynamic SSR: private, per-user data read with the user's cookies.
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import { getSession } from '@/lib/session';
import { formatDate } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/feedback';
import { ProfileForm } from '@/features/accounts/ProfileForm';
import { DeactivateAccountCard } from '@/features/accounts/DeactivateAccountCard';
import type { AccountProfile } from '@/features/accounts/account-types';

export const metadata: Metadata = {
  title: 'My account | Safarny',
  robots: { index: false },
};

const FALLBACK_CURRENCIES = ['EGP', 'AED', 'GBP', 'USD', 'EUR', 'JPY', 'SAR'];

export default async function AccountPage() {
  const user = await getSession();
  if (!user) redirect('/login?next=%2Faccount');
  if (user.mustChangePassword) {
    redirect('/change-password?forced=1&next=%2Faccount');
  }

  let profile: AccountProfile;
  try {
    profile = await serverFetch<AccountProfile>('/api/users/me');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      redirect('/login?next=%2Faccount');
    }
    return <ErrorState message="Your account could not be loaded. Please refresh the page." />;
  }

  let currencies = FALLBACK_CURRENCIES;
  try {
    const list = await serverFetch<string[]>('/api/currencies', { auth: false });
    if (Array.isArray(list) && list.length > 0) currencies = list;
  } catch {
    // keep the fallback list; the backend still validates the choice
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          My account
        </h1>
        <p className="mt-1 text-sm text-muted">
          Member since {profile.createdAt ? formatDate(profile.createdAt) : '—'}
        </p>
      </div>

      <ProfileForm profile={profile} currencies={currencies} />

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Password</h2>
            <p className="mt-1 text-sm text-muted">
              Change the password you use to sign in.
            </p>
          </div>
          <Link
            href="/change-password"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-secondary-foreground hover:bg-surface-muted"
          >
            <KeyRound className="h-4 w-4" />
            Change password
          </Link>
        </div>
      </Card>

      {/* ACC-12: only registered users can deactivate themselves */}
      {profile.role === 'REGISTERED_USER' && <DeactivateAccountCard />}
    </div>
  );
}
