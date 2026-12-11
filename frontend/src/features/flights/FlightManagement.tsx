'use client';

import { AlertTriangle, Pencil, Plus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Modal } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { useToast } from '@/components/ui/toast';
import { ApiError, apiFetch } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { CabinSetupForm } from './FlightCabinSetup';
import { FlightScheduleEditor } from './FlightScheduleEditor';
import {
  cancelFlightBody,
  canManageFlight,
  flightStatusLabel,
  type FlightWrite,
  type ManagedFlight,
} from './flight-management-form';
import { cabinClasses, type SavedCabin } from './flight-setup-form';
import { CABINS } from './search-query';
import type { ReferenceAirport } from './search-types';

function CancelFlightDialog({
  flight,
  onClose,
  onConfirm,
}: {
  flight: ManagedFlight;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const stay = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    stay.current?.focus();
  }, []);

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      await onConfirm(reason);
    } catch (error) {
      setError(
        error instanceof ApiError && error.status < 500
          ? error.message
          : 'Cancellation could not be confirmed. Check the flight before retrying.',
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const close = () => {
    if (!busy.current) onClose();
  };
  return (
    <Modal open onClose={close} title={`Cancel flight ${flight.flightNumber}?`}>
      <form onSubmit={(event) => void confirm(event)} className="space-y-4">
        <p className="text-sm text-muted">
          This cancels the scheduled flight for every traveler. Confirm only when the flight will no
          longer operate.
        </p>
        <FormField label="Reason (optional)" htmlFor="cancellation-reason">
          <textarea
            id="cancellation-reason"
            rows={3}
            maxLength={500}
            value={reason}
            disabled={pending}
            onChange={(event) => setReason(event.target.value)}
            className="w-full rounded-lg border bg-surface p-2 text-sm focus-visible:outline-primary"
          />
        </FormField>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            ref={stay}
            disabled={pending}
            onClick={close}
            className="rounded-lg px-4 py-2 text-sm font-medium text-primary hover:bg-surface-muted focus-visible:outline-primary"
          >
            Keep flight
          </button>
          <Button type="submit" variant="danger" loading={pending}>
            Confirm cancellation
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function FlightManagement({
  initial,
  airports,
  airportError,
}: {
  initial: ManagedFlight;
  airports: ReferenceAirport[];
  airportError?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [flight, setFlight] = useState(initial);
  const [receiptById, setReceipts] = useState<Record<string, SavedCabin>>({});
  const [editor, setEditor] = useState<string | null>(null);
  const [airportsLocked, setAirportsLocked] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [readError, setReadError] = useState('');
  const [notice, setNotice] = useState('');
  const path = ROUTES.moderatorAirlineFlightDetail(flight.id);
  const api = `/api/flights/${flight.id}`;
  const canEdit = canManageFlight(flight.status, Boolean(readError));
  const actionsBusy = refreshing || editor !== null;

  function reportPermissionFailure(error: unknown) {
    if (!(error instanceof ApiError)) return;
    if (error.status === 401) router.replace(loginHref(path));
    if (error.status === 403) router.replace(ROUTES.forbidden);
  }

  async function refreshFlight(cancelled = false, conflict?: string) {
    setRefreshing(true);
    try {
      const latest = await apiFetch<ManagedFlight>(api, { cache: 'no-store' });
      if (latest.id !== initial.id || latest.airlineId !== initial.airlineId) {
        router.replace(ROUTES.forbidden);
        setReadError('The flight could not be verified.');
        return;
      }
      if (!cancelled || latest.status === 'CANCELLED') setFlight(latest);
      setReadError('');
    } catch (error) {
      reportPermissionFailure(error);
      if (cancelled && error instanceof ApiError && error.status === 404) return;
      setReadError(
        conflict ||
          'The flight could not be refreshed. Reload the page to verify the latest details.',
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function onRejected(error: unknown) {
    reportPermissionFailure(error);
    if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
      await refreshFlight(false, error.message);
    }
  }

  function openEditor(next: string) {
    setNotice('');
    setEditor(next);
  }

  function saved(message: string) {
    setNotice(message);
    toast.success(message);
    setEditor(null);
  }

  async function onScheduleSaved(update: FlightWrite) {
    if (update.id !== flight.id || update.airlineId !== flight.airlineId)
      throw new Error('Unexpected flight response');
    const airport = (id: string, previous: ManagedFlight['departureAirport']) => {
      const reference = airports.find((item) => item._id === id);
      return reference
        ? { id, iataCode: reference.iata_code, name: reference.name, timeZone: reference.time_zone }
        : previous;
    };
    setFlight({
      ...flight,
      status: update.status,
      departureTime: update.departureTime,
      arrivalTime: update.arrivalTime,
      departureLocalDate: update.departureLocalDate,
      departureAirport: airport(update.departureAirportId, flight.departureAirport),
      arrivalAirport: airport(update.arrivalAirportId, flight.arrivalAirport),
      durationMinutes: undefined,
    });
    saved('Schedule saved.');
    await refreshFlight();
  }

  function onCabinSaved(receipt: SavedCabin) {
    setReceipts((previous) => ({ ...previous, [receipt.id]: receipt }));
    saved(`${CABINS[receipt.cabinClass]} cabin saved.`);
    void refreshFlight();
  }

  async function onCancel(reason: string) {
    try {
      const update = await apiFetch<FlightWrite>(`${api}/cancel`, {
        method: 'POST',
        json: cancelFlightBody(reason),
      });
      if (
        update.id !== flight.id ||
        update.airlineId !== flight.airlineId ||
        update.status !== 'CANCELLED'
      )
        throw new Error('Cancellation response did not confirm the flight');
      setFlight({ ...flight, status: update.status });
      saved('Flight cancelled.');
      await refreshFlight(true);
    } catch (error) {
      await onRejected(error);
      throw error;
    }
  }

  const editedCabin = flight.cabins.find((cabin) => cabin.id === editor);
  const renderEditor = canEdit && (editor === 'new-cabin' || editedCabin);
  const addedClasses = new Set(flight.cabins.map((cabin) => cabin.cabinClass));
  return (
    <div className="min-w-0 space-y-5" aria-busy={refreshing}>
      <Card className="space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">
              {flight.airline.name} · {flight.airline.code}
            </p>
            <h1 className="text-2xl font-semibold sm:text-3xl">Flight {flight.flightNumber}</h1>
          </div>
          <Badge
            variant={
              flight.status === 'SCHEDULED'
                ? 'primary'
                : flight.status === 'CANCELLED'
                  ? 'danger'
                  : 'neutral'
            }
          >
            {readError && flight.status === 'SCHEDULED' ? 'Last known: ' : ''}
            {flightStatusLabel[flight.status]}
          </Badge>
        </header>
        <Link
          href={ROUTES.moderatorAirlineFlightBookings(flight.id)}
          prefetch={false}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border bg-surface px-3 text-sm font-medium text-primary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Users size={16} aria-hidden="true" /> View bookings
        </Link>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          {(['departure', 'arrival'] as const).map((leg) => {
            const airport = flight[`${leg}Airport`];
            return (
              <div key={leg}>
                <dt className="font-medium capitalize">
                  {leg} · {airport.iataCode}
                </dt>
                <dd>{airport.name}</dd>
                <dd className="text-muted">
                  <LocalDateTime utc={flight[`${leg}Time`]} zone={airport.timeZone} />
                </dd>
              </div>
            );
          })}
          {flight.durationMinutes !== undefined && (
            <div>
              <dt className="font-medium">Flight duration</dt>
              <dd className="text-muted">{Math.round(flight.durationMinutes)} min</dd>
            </div>
          )}
        </dl>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={actionsBusy || Boolean(airportError)}
              onClick={() => openEditor('schedule')}
            >
              <Pencil size={16} aria-hidden="true" /> Edit schedule
            </Button>
            <Button
              id="cancel-flight-action"
              variant="danger"
              disabled={actionsBusy}
              onClick={() => openEditor('cancel')}
            >
              <AlertTriangle size={16} aria-hidden="true" /> Cancel flight
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted">Flight details are read-only.</p>
        )}
        {airportError && canEdit && (
          <p role="alert" className="text-sm text-danger">
            {airportError}
          </p>
        )}
      </Card>
      {notice && (
        <p role="status" className="text-sm font-medium text-success">
          {notice}
        </p>
      )}
      {readError && (
        <p role="alert" className="text-sm text-danger">
          {readError}
        </p>
      )}
      {canEdit && editor === 'schedule' && (
        <FlightScheduleEditor
          flight={flight}
          airports={airports}
          path={path}
          airportsLocked={airportsLocked}
          onLockAirports={() => setAirportsLocked(true)}
          onClose={() => setEditor(null)}
          onSaved={onScheduleSaved}
          onRejected={onRejected}
        />
      )}
      <section className="space-y-3" aria-labelledby="management-cabins">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold" id="management-cabins">
            Cabin configuration
          </h2>
          {canEdit && (
            <Button
              variant="secondary"
              disabled={actionsBusy || addedClasses.size === cabinClasses.length}
              onClick={() => openEditor('new-cabin')}
            >
              <Plus size={16} aria-hidden="true" /> Add cabin
            </Button>
          )}
        </div>
        {flight.cabins.length === 0 && (
          <Card>
            <p className="text-sm text-muted">No cabins configured.</p>
          </Card>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {flight.cabins.map((cabin) => (
            <li key={cabin.id} className="min-w-0">
              <Card padding="sm" className="h-full space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{CABINS[cabin.cabinClass]}</h3>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`Edit ${CABINS[cabin.cabinClass]} cabin`}
                      disabled={actionsBusy}
                      onClick={() => openEditor(cabin.id)}
                    >
                      Edit
                    </Button>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-muted">Seat capacity</dt>
                    <dd>{receiptById[cabin.id]?.seatCount ?? 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">
                      {flight.status === 'CANCELLED'
                        ? 'Last reported availability'
                        : 'Available seats'}
                    </dt>
                    <dd>{cabin.availableSeats}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Fare per seat</dt>
                    <dd>
                      <Money amount={cabin.price} currency={cabin.currency} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Included bags</dt>
                    <dd>{cabin.freeBaggageCount}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Weight per bag</dt>
                    <dd>{cabin.maxBagWeightKg} kg</dd>
                  </div>
                </dl>
              </Card>
            </li>
          ))}
        </ul>
        {renderEditor && (
          <CabinSetupForm
            key={editor}
            cabin={
              editedCabin && { ...editedCabin, seatCount: receiptById[editedCabin.id]?.seatCount }
            }
            cabins={flight.cabins}
            flightId={flight.id}
            returnPath={path}
            onClose={() => setEditor(null)}
            onSaved={onCabinSaved}
            onRejected={onRejected}
          />
        )}
      </section>
      {canEdit && editor === 'cancel' && (
        <CancelFlightDialog
          flight={flight}
          onClose={() => {
            setEditor(null);
            requestAnimationFrame(() => document.getElementById('cancel-flight-action')?.focus());
          }}
          onConfirm={onCancel}
        />
      )}
    </div>
  );
}
