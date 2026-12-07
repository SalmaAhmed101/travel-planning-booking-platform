import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatLocal } from '@/components/ui/LocalDateTime';
import { ApiError, apiFetch } from '@/lib/api';
import { FlightEndpoint, flightErrorField } from './FlightCreationWorkflow';
import { schedulePatch, type FlightWrite, type ManagedFlight } from './flight-management-form';
import { flightSetupSchema, type FlightSetupFields } from './flight-setup-form';
import type { ReferenceAirport } from './search-types';
import { useFlightSetupFailure } from './useFlightSetupFailure';

const localInputPattern = "yyyy-MM-dd'T'HH:mm:ss";

export function FlightScheduleEditor({
  flight,
  airports,
  path,
  airportsLocked,
  onLockAirports,
  onClose,
  onSaved,
  onRejected,
}: {
  flight: ManagedFlight;
  airports: ReferenceAirport[];
  path: string;
  airportsLocked: boolean;
  onLockAirports: () => void;
  onClose: () => void;
  onSaved: (saved: FlightWrite) => Promise<void>;
  onRejected: (error: unknown) => Promise<void>;
}) {
  const initial: FlightSetupFields = {
    flightNumber: flight.flightNumber,
    departureAirportId: flight.departureAirport.id,
    arrivalAirportId: flight.arrivalAirport.id,
    departureDateTime: formatLocal(
      flight.departureTime,
      flight.departureAirport.timeZone,
      localInputPattern,
    ),
    arrivalDateTime: formatLocal(
      flight.arrivalTime,
      flight.arrivalAirport.timeZone,
      localInputPattern,
    ),
  };
  const schema = useMemo(() => flightSetupSchema(airports), [airports]);
  const form = useForm<FlightSetupFields>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: initial,
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const report = useFlightSetupFailure(form, path);
  const [lockedHere, setLockedHere] = useState(false);

  const submit = form.handleSubmit(async (values) => {
    const patch = schedulePatch(initial, values);
    if (Object.keys(patch).length === 0) return onClose();
    try {
      const saved = await apiFetch<FlightWrite>(`/api/flights/${flight.id}`, {
        method: 'PATCH',
        json: patch,
      });
      await onSaved(saved);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.message.startsWith('Airports cannot be changed after a booking')
      ) {
        setLockedHere(true);
        onLockAirports();
        for (const leg of ['departure', 'arrival'] as const) {
          const airport = `${leg}AirportId` as const;
          if (patch[airport]) {
            form.resetField(airport);
            form.resetField(`${leg}DateTime`);
          }
        }
      }
      const field = flightErrorField(error);
      report(
        error,
        'The schedule could not be saved. Try again.',
        field === 'flightNumber' ? undefined : field,
      );
      await onRejected(error);
    }
  });

  const lockAirports = airportsLocked || lockedHere;
  return (
    <Card>
      <form
        onSubmit={submit}
        noValidate
        aria-labelledby="edit-schedule-title"
        className="space-y-4"
      >
        <h2 id="edit-schedule-title" className="text-lg font-semibold">
          Edit schedule
        </h2>
        <p className="text-sm text-muted">
          {lockAirports
            ? 'Airport changes are locked because this flight has a booking.'
            : 'A new airport requires its local date and time. The backend checks for bookings and active holds when saving.'}
        </p>
        <fieldset disabled={isSubmitting} className="grid min-w-0 gap-4 md:grid-cols-2">
          <FlightEndpoint
            direction="departure"
            airports={airports}
            form={form}
            airportLocked={lockAirports}
            clearTimeOnAirportChange
          />
          <FlightEndpoint
            direction="arrival"
            airports={airports}
            form={form}
            airportLocked={lockAirports}
            clearTimeOnAirportChange
          />
        </fieldset>
        {errors.root?.message && (
          <p role="alert" className="text-sm text-danger">
            {errors.root.message}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={isSubmitting} onClick={onClose}>
            Discard changes
          </Button>
          <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
            Save schedule
          </Button>
        </div>
      </form>
    </Card>
  );
}
