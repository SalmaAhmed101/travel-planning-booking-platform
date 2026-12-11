'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import clsx from 'clsx';
import { ArrowRight, PlaneLanding, PlaneTakeoff } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Controller, useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { AirportSelect } from '@/components/reference/AirportSelect';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { ApiError, apiFetch } from '@/lib/api';
import { ROUTES } from '@/lib/nav';
import { FlightCabinSetup } from './FlightCabinSetup';
import { flightSetupSchema, type CreatedFlight, type FlightSetupFields } from './flight-setup-form';
import type { ReferenceAirport } from './search-types';
import { useFlightSetupFailure } from './useFlightSetupFailure';

export function flightErrorField(error: unknown): keyof FlightSetupFields | undefined {
  if (!(error instanceof ApiError)) return;
  if (error.status === 409 && error.message.includes('flight number')) return 'flightNumber';
  if (/^Departure airport/.test(error.message)) return 'departureAirportId';
  if (/^Arrival airport/.test(error.message)) return 'arrivalAirportId';
  if (/^Departure (?:time|date-time)/.test(error.message)) return 'departureDateTime';
  if (/^Arrival (?:time|date-time)/.test(error.message)) return 'arrivalDateTime';
}

export function FlightEndpoint({
  direction,
  airports,
  form,
  airportLocked = false,
  clearTimeOnAirportChange = false,
}: {
  direction: 'departure' | 'arrival';
  airports: ReferenceAirport[];
  form: UseFormReturn<FlightSetupFields>;
  airportLocked?: boolean;
  clearTimeOnAirportChange?: boolean;
}) {
  const airportKey = `${direction}AirportId` as const;
  const timeKey = `${direction}DateTime` as const;
  const label = direction === 'departure' ? 'Departure' : 'Arrival';
  const Icon = direction === 'departure' ? PlaneTakeoff : PlaneLanding;
  const selected = useWatch({ control: form.control, name: airportKey });
  const zone = airports.find((airport) => airport._id === selected)?.time_zone;
  const timeError = form.formState.errors[timeKey]?.message;

  return (
    <fieldset className="min-w-0 space-y-4 rounded-xl border bg-surface-muted/65 p-4">
      <legend className="flex items-center gap-2 pr-2 font-semibold text-foreground">
        <Icon size={17} aria-hidden="true" className="text-primary" /> {label}
      </legend>
      <Controller
        name={airportKey}
        control={form.control}
        rules={{
          deps:
            direction === 'departure'
              ? ['arrivalAirportId', 'departureDateTime', 'arrivalDateTime']
              : 'arrivalDateTime',
        }}
        render={({ field, fieldState }) => (
          <FormField
            label={`${label} airport`}
            htmlFor={airportKey}
            error={fieldState.error?.message}
            required
          >
            <div
              className={clsx(
                '[&_select]:focus-visible:ring-2 [&_select]:focus-visible:ring-primary/25',
                fieldState.invalid && '[&_select]:border-danger',
              )}
              onBlur={field.onBlur}
              ref={(wrapper) => {
                const select = wrapper?.querySelector('select');
                if (!select) return;
                // The shared AirportSelect currently supplies only the placeholder option.
                if (select.options.length === 1 && select.options[0].value === '') {
                  for (const airport of airports) {
                    select.add(new Option(`${airport.iata_code} — ${airport.name}`, airport._id));
                  }
                }
                select.id = airportKey;
                select.setAttribute('aria-required', 'true');
                select.setAttribute('aria-invalid', String(fieldState.invalid));
                select.value = field.value;
                select.disabled = airportLocked;
                field.ref(select);
              }}
            >
              <AirportSelect
                value={field.value}
                onChange={(id) => {
                  if (clearTimeOnAirportChange && id !== field.value) {
                    form.setValue(timeKey, '', { shouldDirty: true });
                  }
                  field.onChange(id);
                }}
              />
            </div>
          </FormField>
        )}
      />
      <FormField
        label={`${label} local date and time`}
        htmlFor={timeKey}
        error={timeError}
        required
      >
        <Input
          {...form.register(timeKey, {
            deps: direction === 'departure' ? 'arrivalDateTime' : undefined,
          })}
          id={timeKey}
          type="datetime-local"
          step={1}
          aria-describedby={`${timeKey}-zone`}
          aria-required="true"
          aria-invalid={Boolean(timeError)}
          hasError={Boolean(timeError)}
          className="min-w-0"
        />
        <span id={`${timeKey}-zone`} className="text-xs text-muted">
          {zone ? `Airport time zone: ${zone}` : `Use the local time at the ${direction} airport.`}
        </span>
      </FormField>
    </fieldset>
  );
}

function FlightScheduleForm({
  airports,
  onCreated,
}: {
  airports: ReferenceAirport[];
  onCreated: (flight: CreatedFlight) => void;
}) {
  const schema = useMemo(() => flightSetupSchema(airports), [airports]);
  const form = useForm<FlightSetupFields>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      flightNumber: '',
      departureAirportId: '',
      arrivalAirportId: '',
      departureDateTime: '',
      arrivalDateTime: '',
    },
  });
  const { errors, isSubmitting } = form.formState;
  const inProgress = useRef(false);
  const reportFailure = useFlightSetupFailure(form);
  const toast = useToast();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inProgress.current) return;
    inProgress.current = true;
    try {
      await form.handleSubmit(async (values) => {
        try {
          const flight = await apiFetch<CreatedFlight>('/api/flights', {
            method: 'POST',
            json: values,
          });
          if (!flight?.id) throw new Error('Flight creation response has no ID');
          toast.success('Flight created.');
          onCreated(flight);
        } catch (error) {
          reportFailure(
            error,
            'The flight could not be created. Try again.',
            flightErrorField(error),
          );
        }
      })(event);
    } finally {
      inProgress.current = false;
    }
  }

  return (
    <Card>
      <form
        aria-labelledby="flight-information-title"
        className="space-y-5"
        noValidate
        onSubmit={(event) => void submit(event)}
      >
        <div>
          <h2 id="flight-information-title" className="text-lg font-semibold">
            Flight information
          </h2>
          <p className="mt-1 text-sm text-muted">Save the schedule to start configuring cabins.</p>
        </div>
        <fieldset disabled={isSubmitting} className="min-w-0 space-y-5">
          <FormField
            label="Flight number"
            htmlFor="flight-number"
            error={errors.flightNumber?.message}
            className="max-w-xs"
            required
          >
            <Input
              {...form.register('flightNumber')}
              id="flight-number"
              placeholder="e.g. MS777"
              autoComplete="off"
              autoCapitalize="characters"
              aria-required="true"
              aria-invalid={Boolean(errors.flightNumber)}
              hasError={Boolean(errors.flightNumber)}
            />
          </FormField>
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            <FlightEndpoint direction="departure" airports={airports} form={form} />
            <FlightEndpoint direction="arrival" airports={airports} form={form} />
          </div>
        </fieldset>
        {errors.root?.message && (
          <p role="alert" className="rounded-lg border border-danger/25 p-3 text-sm text-danger">
            {errors.root.message}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Link
            href={ROUTES.moderatorAirline}
            className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-medium text-primary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary"
          >
            Cancel
          </Link>
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? 'Creating flight…' : 'Create flight'}
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function FlightCreationWorkflow({ airports }: { airports: ReferenceAirport[] }) {
  const [flight, setFlight] = useState<CreatedFlight | null>(null);
  return flight ? (
    <FlightCabinSetup flight={flight} airports={airports} />
  ) : (
    <FlightScheduleForm airports={airports} onCreated={setFlight} />
  );
}
