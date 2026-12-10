// Owner: M7 (Req: GEN-10, GEN-03). Hide, show again or delete any item by type and id.
'use client';

import { useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/confirm';
import {
  isObjectId,
  REPORT_TYPES,
  REPORT_TYPE_LABEL,
  type ReportType,
} from './report-utils';

const fieldClass =
  'h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40';

export function ContentModerationForm({
  initialType,
  initialId,
}: {
  initialType: ReportType | null;
  initialId: string;
}) {
  const confirm = useConfirm();
  const [type, setType] = useState<ReportType>(initialType ?? 'post');
  const [id, setId] = useState(initialId);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);

  const idOk = isObjectId(id);

  async function act(kind: 'hide' | 'show' | 'delete') {
    if (!idOk) {
      setResult({ kind: 'error', text: 'Enter a valid 24-character id.' });
      return;
    }
    if (kind !== 'show') {
      const ok = await confirm({
        title: kind === 'hide' ? 'Hide this content?' : 'Delete this content?',
        message:
          kind === 'hide'
            ? 'It disappears from public pages. Its author and admins still see it with a Hidden badge.'
            : 'It is removed for good. This cannot be undone.',
        confirmLabel: kind === 'hide' ? 'Hide' : 'Delete',
        danger: kind === 'delete',
      });
      if (!ok) return;
    }
    setBusy(kind);
    setResult(null);
    const cleanId = id.trim();
    try {
      const res =
        kind === 'delete'
          ? await apiFetch<{ message?: string }>(
              `/api/admin/content/${type}/${cleanId}`,
              { method: 'DELETE' },
            )
          : await apiFetch<{ message?: string }>(
              `/api/admin/content/${type}/${cleanId}/hide`,
              { method: 'PATCH', json: { hidden: kind === 'hide' } },
            );
      setResult({ kind: 'ok', text: res?.message ?? 'Done.' });
    } catch (e) {
      setResult({
        kind: 'error',
        text: e instanceof ApiError ? e.message : 'Action failed.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
        <div>
          <label
            htmlFor="content-type"
            className="mb-1 block text-sm font-medium text-foreground"
          >
            Type
          </label>
          <select
            id="content-type"
            value={type}
            onChange={(e) => setType(e.target.value as ReportType)}
            className={fieldClass}
          >
            {REPORT_TYPES.map((t) => (
              <option key={t} value={t}>
                {REPORT_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="content-id"
            className="mb-1 block text-sm font-medium text-foreground"
          >
            Content id
          </label>
          <input
            id="content-id"
            type="text"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="24-character id"
            className={fieldClass}
            aria-invalid={id !== '' && !idOk ? true : undefined}
          />
          {id !== '' && !idOk && (
            <p className="mt-1 text-xs text-danger">
              The id must be 24 letters and numbers.
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          loading={busy === 'hide'}
          disabled={busy !== null || !idOk}
          onClick={() => act('hide')}
        >
          Hide
        </Button>
        <Button
          variant="secondary"
          loading={busy === 'show'}
          disabled={busy !== null || !idOk}
          onClick={() => act('show')}
        >
          Show again
        </Button>
        <Button
          variant="danger"
          loading={busy === 'delete'}
          disabled={busy !== null || !idOk}
          onClick={() => act('delete')}
        >
          Delete
        </Button>
      </div>

      {result && (
        <p
          role={result.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-3 py-2 text-sm ${
            result.kind === 'error'
              ? 'border-danger/40 bg-danger/10 text-danger'
              : 'border-success/30 bg-success/10 text-success'
          }`}
        >
          {result.text}
        </p>
      )}
    </div>
  );
}