// Owner: M4 (Req: HTL-04, HTL-05, HTL-06)
'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/confirm';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { DateRange, ModeratorRoom } from './moderator-types';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function RangeForm({
  idPrefix,
  submitLabel,
  withReason,
  onSubmit,
}: {
  idPrefix: string;
  submitLabel: string;
  withReason?: boolean;
  onSubmit: (from: string, to: string, reason?: string) => Promise<string | null>;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [errs, setErrs] = useState<{ from?: string; to?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: { from?: string; to?: string } = {};
    if (!DATE.test(from)) next.from = 'Choose a start date';
    if (!DATE.test(to)) next.to = 'Choose an end date';
    else if (DATE.test(from) && to <= from) next.to = 'End date must be after the start date';
    setErrs(next);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    const message = await onSubmit(from, to, reason.trim() || undefined);
    setBusy(false);
    if (message) {
      setErrs({ form: message });
    } else {
      setFrom('');
      setTo('');
      setReason('');
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <FormField label="From (first night)" htmlFor={`${idPrefix}-from`} error={errs.from}>
          <Input
            id={`${idPrefix}-from`}
            type="date"
            value={from}
            hasError={!!errs.from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </FormField>
        <FormField label="To (check-out day)" htmlFor={`${idPrefix}-to`} error={errs.to}>
          <Input
            id={`${idPrefix}-to`}
            type="date"
            value={to}
            hasError={!!errs.to}
            onChange={(e) => setTo(e.target.value)}
          />
        </FormField>
        {withReason && (
          <FormField label="Reason (optional)" htmlFor={`${idPrefix}-reason`}>
            <Input
              id={`${idPrefix}-reason`}
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
        )}
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
      </div>
      {errs.form && (
        <p role="alert" className="text-sm font-medium text-danger">
          {errs.form}
        </p>
      )}
    </form>
  );
}

function RangeList({
  title,
  empty,
  ranges,
  actionLabel,
  onAction,
}: {
  title: string;
  empty: string;
  ranges: DateRange[];
  actionLabel: string;
  onAction: (range: DateRange) => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {ranges.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {ranges.map((r) => (
            <li
              key={`${r.from}-${r.to}`}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
            >
              <span className="text-foreground">
                {formatDate(r.from)} to {formatDate(r.to)}
                {r.reason && <span className="text-muted"> · {r.reason}</span>}
              </span>
              <Button variant="ghost" size="sm" onClick={() => onAction(r)}>
                {actionLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function RoomAvailability({
  hotelId,
  room,
}: {
  hotelId: string;
  room: ModeratorRoom;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const base = `/api/hotels/${hotelId}/rooms/${room._id}/availability`;

  const run = async (
    request: () => Promise<unknown>,
    success: string,
  ): Promise<string | null> => {
    try {
      await request();
      toast.success(success);
      router.refresh();
      return null;
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Something went wrong';
      toast.error(message);
      return message;
    }
  };

  const addRange = (from: string, to: string) =>
    run(() => apiFetch(base, { method: 'POST', json: { from, to } }), 'Bookable dates added');

  const block = (from: string, to: string, reason?: string) =>
    run(
      () => apiFetch(base, { method: 'PATCH', json: { action: 'block', from, to, reason } }),
      'Dates blocked',
    );

  const removeRange = async (range: DateRange) => {
    const ok = await confirm({
      title: 'Remove bookable dates?',
      message: `${formatDate(range.from)} to ${formatDate(range.to)} will no longer be offered. This is refused if the dates have reservations.`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    await run(
      () =>
        apiFetch(base, {
          method: 'PATCH',
          json: { action: 'removeRange', from: range.from, to: range.to },
        }),
      'Bookable dates removed',
    );
  };

  const unblock = async (range: DateRange) => {
    const ok = await confirm({
      title: 'Unblock these dates?',
      message: `${formatDate(range.from)} to ${formatDate(range.to)} can be booked again.`,
      confirmLabel: 'Unblock',
    });
    if (!ok) return;
    await run(
      () =>
        apiFetch(base, {
          method: 'PATCH',
          json: { action: 'unblock', from: range.from, to: range.to },
        }),
      'Dates unblocked',
    );
  };

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-foreground">Bookable dates</h3>
        <RangeList
          title="Current ranges"
          empty="No bookable dates yet. Guests cannot book this room."
          ranges={room.bookableRanges}
          actionLabel="Remove"
          onAction={removeRange}
        />
        <RangeForm idPrefix="add" submitLabel="Add dates" onSubmit={addRange} />
      </div>

      <div className="space-y-4">
        <h3 className="text-base font-semibold text-foreground">Blocked dates</h3>
        <RangeList
          title="Current blocks"
          empty="No blocked dates."
          ranges={room.blockedRanges}
          actionLabel="Unblock"
          onAction={unblock}
        />
        <RangeForm idPrefix="block" submitLabel="Block dates" withReason onSubmit={block} />
      </div>
    </div>
  );
}
