// Owner: M7 (Req: GEN-09, GEN-02). Report one item with a reason.
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ApiError, apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/components/ui/toast';
import {
  REPORT_TYPE_LABEL,
  type ReportType,
  viewHref,
} from './report-utils';

const MAX = 500;

function firstMessage(e: ApiError): string {
  const first = e.details?.[0];
  if (first) return Object.values(first.constraints).join(', ');
  return e.message;
}

export function ReportForm({ type, id }: { type: ReportType; id: string }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'sent' | 'already' | null>(null);

  const backHref = viewHref(type, id) ?? '/blog';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = reason.trim();
    if (!text) {
      setError('Please tell us what is wrong.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        json: { targetType: type.toUpperCase(), targetId: id, reason: text },
      });
      toast.success('Report sent.');
      setDone('sent');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDone('already');
      } else if (err instanceof ApiError && err.status === 404) {
        setError('This content no longer exists.');
      } else if (err instanceof ApiError && err.status === 403) {
        setError('Only registered users can report content.');
      } else if (err instanceof ApiError) {
        setError(firstMessage(err));
      } else {
        setError('Could not send your report. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Card>
        <p className="text-base font-semibold text-foreground">
          {done === 'sent'
            ? 'Thank you, your report was sent.'
            : 'You already reported this content.'}
        </p>
        <p className="mt-2 text-sm text-muted">
          {done === 'sent'
            ? 'A moderator will review it.'
            : 'A moderator will review it, you do not need to report it again.'}
        </p>
        <Link
          href={backHref}
          className="mt-4 inline-block text-sm font-medium text-primary hover:underline"
        >
          &larr; Go back
        </Link>
      </Card>
    );
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">
          You are reporting a <strong>{REPORT_TYPE_LABEL[type]}</strong>. You can
          report each item once.
        </p>

        <div>
          <label
            htmlFor="report-reason"
            className="mb-1 block text-sm font-medium text-foreground"
          >
            Reason
          </label>
          <textarea
            id="report-reason"
            rows={5}
            maxLength={MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Spam, offensive language, misleading information..."
            aria-invalid={error ? true : undefined}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <p className="mt-1 text-right text-xs text-muted">
            {reason.length}/{MAX}
          </p>
          {error && (
            <p role="alert" className="mt-1 text-sm text-danger">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit" loading={busy} disabled={!reason.trim()}>
            Send report
          </Button>
          <Link
            href={backHref}
            className="text-sm font-medium text-muted hover:text-foreground"
          >
            Cancel
          </Link>
        </div>
      </form>
    </Card>
  );
}