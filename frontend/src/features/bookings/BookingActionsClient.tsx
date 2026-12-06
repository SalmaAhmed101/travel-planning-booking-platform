'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Download, Star, XCircle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { formatMoney } from '@/lib/format';
import { ROUTES } from '@/lib/nav';
import type { BookingStatus } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Money } from '@/components/ui/Money';
import { TextArea } from '@/components/ui/TextArea';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import type {
  CheckoutBookingType,
  RefundPreviewResponse,
} from './types';

export interface BookingActionsClientProps {
  bookingType: CheckoutBookingType;
  bookingId: string;
  status: BookingStatus;
  initialPreview: RefundPreviewResponse | null;
}

export function BookingActionsClient({
  bookingType,
  bookingId,
  status,
  initialPreview,
}: BookingActionsClientProps) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();

  const [reason, setReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDownloadETicket = async () => {
    setDownloading(true);
    try {
      const url = `/api/flight-bookings/${bookingId}/e-ticket`;
      let res = await fetch(url, { credentials: 'include' });

      // Mirror apiFetch silent refresh on expired 15-minute access cookie (ACC-19)
      if (res.status === 401) {
        const refreshRes = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'include',
        });
        if (refreshRes.ok) {
          res = await fetch(url, { credentials: 'include' });
        } else {
          window.location.assign(loginHref());
          return;
        }
      }

      if (res.status === 401) {
        window.location.assign(loginHref());
        return;
      }

      if (!res.ok) {
        throw new Error('Could not download e-ticket PDF.');
      }

      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || `e-ticket-${bookingId}.pdf`;

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Could not download e-ticket PDF.',
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleCancel = async () => {
    if (!initialPreview?.canCancel) return;

    const refundText =
      initialPreview.refundAmount > 0
        ? `Based on the cancellation policy (${initialPreview.refundPercentage}% tier), you will receive a refund of ${formatMoney(initialPreview.refundAmount, initialPreview.currency)}.`
        : 'Based on the cancellation policy, this booking is currently non-refundable (0% refund).';

    const ok = await confirm({
      title:
        bookingType === 'flight'
          ? 'Cancel Flight Booking?'
          : 'Cancel Hotel Reservation?',
      message: `${refundText} This action cannot be undone.`,
      confirmLabel: 'Confirm Cancellation',
      danger: true,
    });

    if (!ok) return;

    setCancelling(true);
    setErrorMsg(null);
    try {
      const endpoint =
        bookingType === 'flight'
          ? `/api/flight-bookings/${bookingId}/cancel`
          : `/api/hotel-bookings/${bookingId}/cancel`;

      await apiFetch(endpoint, {
        method: 'POST',
        json: reason.trim() ? { reason: reason.trim() } : {},
      });
      toast.success('Booking cancelled successfully.');
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not cancel this booking.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center gap-3">
        {status === 'PENDING_PAYMENT' && (
          <Link
            href={
              bookingType === 'flight'
                ? ROUTES.checkoutFlight(bookingId)
                : ROUTES.checkoutHotel(bookingId)
            }
          >
            <Button variant="primary">Complete Payment</Button>
          </Link>
        )}

        {bookingType === 'flight' &&
          (status === 'CONFIRMED' || status === 'COMPLETED') && (
            <Button
              variant="primary"
              loading={downloading}
              onClick={handleDownloadETicket}
            >
              <Download className="h-4 w-4" />
              <span>Download E-Ticket (PDF)</span>
            </Button>
          )}

        {bookingType === 'flight' && status === 'CONFIRMED' && (
          <>
            <Link href={ROUTES.flightBookingChange(bookingId)}>
              <Button variant="secondary">Change Flight / Date</Button>
            </Link>
            <Link href={ROUTES.seatSelection(bookingId)}>
              <Button variant="secondary">Select Seat</Button>
            </Link>
          </>
        )}

        {bookingType === 'hotel' && status === 'COMPLETED' && (
          <Link href={ROUTES.reviewNew(bookingId)}>
            <Button variant="primary">
              <Star className="h-4 w-4" />
              <span>Write a Review</span>
            </Button>
          </Link>
        )}
      </div>

      {/* Cancellation & Refund Preview Card (FLT-26 / HTL-21) */}
      {status === 'CONFIRMED' && initialPreview && (
        <Card className="space-y-4 border-danger/20">
          <div className="flex items-center gap-2">
            <XCircle className="h-5 w-5 text-danger" />
            <h2 className="text-base font-semibold text-foreground">
              Cancel {bookingType === 'flight' ? 'Flight Booking' : 'Reservation'}
            </h2>
          </div>

          {initialPreview.canCancel ? (
            <>
              <div className="space-y-1 rounded-lg border border-border bg-surface-muted/60 p-3.5 text-sm">
                <p className="font-medium text-foreground">
                  Refund Preview ({initialPreview.refundPercentage}% tier)
                </p>
                <p className="text-muted">
                  Estimated refund:{' '}
                  <strong className="text-foreground">
                    <Money
                      amount={initialPreview.refundAmount}
                      currency={initialPreview.currency}
                    />
                  </strong>{' '}
                  out of{' '}
                  <Money
                    amount={initialPreview.totalAmount}
                    currency={initialPreview.currency}
                  />{' '}
                  ({initialPreview.daysRemaining} days remaining).
                </p>
                {bookingType === 'hotel' && (
                  <p className="text-xs text-muted">
                    Reservations are cancelled as a whole across all rooms;
                    partial room cancellation is not supported.
                  </p>
                )}
              </div>

              <FormField
                label="Cancellation Reason (optional)"
                htmlFor="cancel-reason"
              >
                <TextArea
                  id="cancel-reason"
                  rows={2}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional reason for cancelling..."
                />
              </FormField>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <Button
                  variant="danger"
                  loading={cancelling}
                  onClick={handleCancel}
                >
                  Cancel {bookingType === 'flight' ? 'Booking' : 'Reservation'}
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">
              {initialPreview.reason ||
                'This booking can no longer be cancelled.'}
            </p>
          )}
        </Card>
      )}
    </div>
  );
}