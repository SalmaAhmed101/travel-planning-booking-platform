// Owner: M2 (Req: ACC-15, GEN-03)
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import { newModeratorHref, type AdminProvider } from './admin-providers';

// ACC-15: deactivate / reactivate a hotel or airline after a confirmation
export function ProviderRowActions({ provider }: { provider: AdminProvider }) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = provider.type === 'hotel' ? 'hotel' : 'airline';

  const toggle = async () => {
    setError(null);
    const deactivate = provider.isActive;
    const ok = await confirm(
      deactivate
        ? {
            title: `Deactivate this ${label}?`,
            message: `${provider.name} will be hidden from search and cannot be booked. Existing confirmed bookings stay valid. Its moderators and travellers with confirmed bookings will be notified.`,
            confirmLabel: `Deactivate ${label}`,
            danger: true,
          }
        : {
            title: `Reactivate this ${label}?`,
            message: `${provider.name} will appear in search and can be booked again. Its moderators and travellers with confirmed bookings will be notified.`,
            confirmLabel: `Reactivate ${label}`,
          },
    );
    if (!ok) return;
    setBusy(true);
    try {
      await apiFetch(
        `/api/admin/providers/${provider.type}/${provider.id}/${deactivate ? 'deactivate' : 'reactivate'}`,
        { method: 'PATCH' },
      );
      toast.success(`${provider.name} was ${deactivate ? 'deactivated' : 'reactivated'}.`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status < 500 && err.message
          ? err.message
          : `The ${label} could not be updated.`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2 whitespace-nowrap">
        <Button
          size="sm"
          variant={provider.isActive ? 'danger' : 'secondary'}
          loading={busy}
          onClick={toggle}
        >
          {provider.isActive ? 'Deactivate' : 'Reactivate'}
        </Button>
        <Link
          href={newModeratorHref(provider)}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-foreground hover:bg-surface-muted"
        >
          <UserPlus className="h-4 w-4" /> Add moderator
        </Link>
      </div>
      {error && (
        <p role="alert" className="max-w-56 text-right text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
