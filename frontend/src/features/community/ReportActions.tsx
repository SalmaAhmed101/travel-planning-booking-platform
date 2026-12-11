// Owner: M7 (Req: GEN-10, GEN-03). Dismiss / hide / delete from the report queue.
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';

export function ReportActions({
  reportId,
  targetType,
  targetId,
}: {
  reportId: string;
  targetType: string;
  targetId: string;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const type = targetType.toLowerCase();

  async function run(key: string, task: () => Promise<unknown>, okMsg: string) {
    setBusy(key);
    try {
      await task();
      toast.success(okMsg);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Action failed.');
    } finally {
      setBusy(null);
    }
  }

  async function dismiss() {
    const ok = await confirm({
      title: 'Dismiss this report?',
      message: 'The content stays visible.',
      confirmLabel: 'Dismiss',
    });
    if (!ok) return;
    await run(
      'dismiss',
      () =>
        apiFetch(`/api/admin/reports/${reportId}`, {
          method: 'PATCH',
          json: { status: 'DISMISSED', resolutionNote: 'Dismissed by admin' },
        }),
      'Report dismissed.',
    );
  }

  async function hide() {
    const ok = await confirm({
      title: 'Hide this content?',
      message:
        'It disappears from public pages. Its author and admins still see it with a Hidden badge.',
      confirmLabel: 'Hide',
    });
    if (!ok) return;
    await run(
      'hide',
      () =>
        apiFetch(`/api/admin/content/${type}/${targetId}/hide`, {
          method: 'PATCH',
          json: { hidden: true },
        }),
      'Content hidden.',
    );
  }

  async function remove() {
    const ok = await confirm({
      title: 'Delete this content?',
      message: 'It is removed for good. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    await run(
      'delete',
      () =>
        apiFetch(`/api/admin/content/${type}/${targetId}`, {
          method: 'DELETE',
        }),
      'Content deleted.',
    );
  }

  const disabled = busy !== null;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant="secondary"
        loading={busy === 'dismiss'}
        disabled={disabled}
        onClick={dismiss}
      >
        Dismiss
      </Button>
      <Button
        size="sm"
        variant="secondary"
        loading={busy === 'hide'}
        disabled={disabled}
        onClick={hide}
      >
        Hide content
      </Button>
      <Button
        size="sm"
        variant="danger"
        loading={busy === 'delete'}
        disabled={disabled}
        onClick={remove}
      >
        Delete content
      </Button>
    </div>
  );
}