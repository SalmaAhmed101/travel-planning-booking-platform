// Owner: M2 (Req: ACC-13)
// Dynamic SSR shell (admin only) + client form; ?type=&providerId=&providerName= pre-fill it.
import type { Metadata } from 'next';
import { requireRole } from '@/lib/session';
import { NewModeratorForm } from '@/features/accounts/NewModeratorForm';
import { parseModeratorPrefill } from '@/features/accounts/admin-providers';

export const metadata: Metadata = {
  title: 'New moderator | Safarny Admin',
  robots: { index: false },
};

export default async function NewModeratorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole('ADMIN');
  const prefill = parseModeratorPrefill(await searchParams);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          New moderator
        </h1>
        <p className="mt-1 text-sm text-muted">
          Create a hotel or airline moderator linked to one provider. They sign
          in with the temporary password and must choose their own.
        </p>
      </div>
      {/* key: a new prefill (e.g. from another provider row) starts a fresh form */}
      <NewModeratorForm
        key={`${prefill.type}-${prefill.providerId ?? ''}`}
        prefill={prefill}
      />
    </div>
  );
}
