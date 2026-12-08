// Owner: M2 (Req: ACC-12, GEN-03)
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useSession } from '@/lib/use-session';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/confirm';
import { forgetSession } from './session-refresh';

// ACC-12: registered users only; the backend blocks it while confirmed bookings are upcoming.
export function DeactivateAccountCard() {
  const router = useRouter();
  const confirm = useConfirm();
  const { refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deactivate = async () => {
    setError(null);
    const ok = await confirm({
      title: 'Deactivate your account?',
      message:
        'You will be signed out and will not be able to sign in again. Your published posts will be hidden and your comments and reviews will show as "Deleted user". This cannot be undone from your side.',
      confirmLabel: 'Deactivate account',
      danger: true,
    });
    if (!ok) return;

    setBusy(true);
    try {
      await apiFetch('/api/users/me', { method: 'DELETE' });
      forgetSession();
      await refresh(); // the backend already cleared the session cookies
      router.replace('/login?deactivated=1');
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'UPCOMING_BOOKINGS'
          ? err.message
          : 'Your account could not be deactivated. Please try again.',
      );
      setBusy(false);
    }
  };

  return (
    <Card className="border-danger/30">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        <div className="flex-1">
          <h2 className="text-lg font-semibold text-foreground">
            Deactivate account
          </h2>
          <p className="mt-1 text-sm text-muted">
            Close your Safarny account. You cannot do this while you have
            upcoming confirmed bookings.
          </p>
          {error && (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-sm text-danger"
            >
              {error}
            </p>
          )}
          <Button
            variant="danger"
            className="mt-4"
            loading={busy}
            onClick={deactivate}
          >
            Deactivate my account
          </Button>
        </div>
      </div>
    </Card>
  );
}
