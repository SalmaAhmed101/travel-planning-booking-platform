import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2, Plus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/toast';
import { ApiError, apiFetch } from '@/lib/api';
import { ROUTES } from '@/lib/nav';
import {
  cabinClasses,
  cabinSetupPatch,
  cabinSetupSchema,
  cabinSetupValues,
  type CabinSetupFields,
  type CreatedFlight,
  type EditableCabin,
  type SavedCabin,
} from './flight-setup-form';
import { CABINS } from './search-query';
import type { ReferenceAirport } from './search-types';
import { useFlightSetupFailure } from './useFlightSetupFailure';

const numberInputs = [
  { field: 'seatCount', label: 'Seat capacity', min: 1, step: '1', inputMode: 'numeric' },
  { field: 'price', label: 'Fare per seat', min: 0.01, step: '0.01', inputMode: 'decimal' },
  { field: 'freeBaggageCount', label: 'Included bags', min: 0, step: '1', inputMode: 'numeric' },
  {
    field: 'maxBagWeightKg',
    label: 'Maximum weight per bag (kg)',
    min: 0,
    step: 'any',
    inputMode: 'decimal',
  },
] as const;

export function CabinSetupForm({
  cabin,
  cabins,
  flightId,
  onClose,
  onSaved,
  returnPath,
  onRejected,
}: {
  cabin?: EditableCabin;
  cabins: readonly EditableCabin[];
  flightId: string;
  onClose: () => void;
  onSaved: (saved: SavedCabin) => void;
  returnPath?: string;
  onRejected?: (error: unknown) => void | Promise<void>;
}) {
  const usedClasses = useMemo(() => cabins.map((item) => item.cabinClass), [cabins]);
  const capacityOptional = cabin !== undefined && cabin.seatCount === undefined;
  const schema = useMemo(
    () => cabinSetupSchema(cabin ? [] : usedClasses, capacityOptional),
    [cabin, usedClasses, capacityOptional],
  );
  const form = useForm<CabinSetupFields>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: {
      cabinClass: cabin?.cabinClass ?? '',
      seatCount: cabin?.seatCount === undefined ? '' : String(cabin.seatCount),
      price: cabin ? String(cabin.price) : '',
      freeBaggageCount: cabin ? String(cabin.freeBaggageCount) : '0',
      maxBagWeightKg: cabin ? String(cabin.maxBagWeightKg) : '',
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const reportFailure = useFlightSetupFailure(form, returnPath);
  const inProgress = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inProgress.current) return;
    inProgress.current = true;
    try {
      await form.handleSubmit(async (values) => {
        const path = `/api/flights/${encodeURIComponent(flightId)}/cabins`;
        const numbers = cabinSetupValues(values);
        const json = cabin
          ? cabinSetupPatch(cabin, {
              ...numbers,
              seatCount: values.seatCount ? numbers.seatCount : undefined,
            })
          : { cabinClass: values.cabinClass, ...numbers };
        if (!Object.keys(json).length) {
          onClose();
          return;
        }
        try {
          const saved = await apiFetch<SavedCabin>(
            cabin ? `${path}/${encodeURIComponent(cabin.id)}` : path,
            { method: cabin ? 'PATCH' : 'POST', json },
          );
          if (!saved?.id || (cabin && saved.id !== cabin.id)) {
            throw new Error('Unexpected cabin save response');
          }
          onSaved(saved);
        } catch (error) {
          let field: keyof CabinSetupFields | undefined;
          if (error instanceof ApiError && error.status === 409) {
            if (error.message.includes('class already exists')) field = 'cabinClass';
            if (error.message.startsWith('Capacity must cover')) field = 'seatCount';
          }
          reportFailure(error, 'The cabin could not be saved. Try again.', field);
          await onRejected?.(error);
        }
      })(event);
    } finally {
      inProgress.current = false;
    }
  }

  return (
    <Card className="border-primary/25">
      <form
        aria-labelledby="cabin-editor-title"
        className="space-y-4"
        noValidate
        onSubmit={(event) => void submit(event)}
      >
        <h3 id="cabin-editor-title" className="text-lg font-semibold">
          {cabin ? `Edit ${CABINS[cabin.cabinClass]}` : 'Add a cabin'}
        </h3>
        <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
          {!cabin && (
            <FormField
              label="Cabin class"
              htmlFor="cabin-class"
              error={errors.cabinClass?.message}
              className="max-w-xs"
              required
            >
              <Select
                {...form.register('cabinClass')}
                id="cabin-class"
                aria-required="true"
                aria-invalid={Boolean(errors.cabinClass)}
                hasError={Boolean(errors.cabinClass)}
              >
                <option value="">Choose cabin class</option>
                {cabinClasses.map((value) => (
                  <option key={value} value={value} disabled={usedClasses.includes(value)}>
                    {CABINS[value]}
                    {usedClasses.includes(value) ? ' (configured)' : ''}
                  </option>
                ))}
              </Select>
            </FormField>
          )}
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            {numberInputs.map(({ field, label, ...attributes }) => {
              const error = errors[field]?.message;
              const id = `cabin-${field}`;
              return (
                <FormField
                  key={field}
                  label={label}
                  htmlFor={id}
                  error={error}
                  hint={
                    field === 'seatCount' && capacityOptional
                      ? 'Leave blank to keep the saved capacity.'
                      : field === 'price'
                        ? 'Enter the amount in the platform currency.'
                        : undefined
                  }
                  required={field !== 'seatCount' || !capacityOptional}
                >
                  <Input
                    {...form.register(field)}
                    {...attributes}
                    id={id}
                    type="number"
                    aria-required={field !== 'seatCount' || !capacityOptional}
                    aria-invalid={Boolean(error)}
                    hasError={Boolean(error)}
                  />
                </FormField>
              );
            })}
          </div>
        </fieldset>
        {errors.root?.message && (
          <p role="alert" className="rounded-lg border border-danger/25 p-3 text-sm text-danger">
            {errors.root.message}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting} disabled={Boolean(cabin) && !isDirty}>
            {isSubmitting ? 'Saving cabin…' : 'Save cabin'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function CabinSummary({
  cabin,
  onEdit,
  editorOpen,
}: {
  cabin: SavedCabin;
  onEdit: () => void;
  editorOpen: boolean;
}) {
  const label = CABINS[cabin.cabinClass];
  return (
    <Card padding="sm" className="h-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{label}</h3>
        <Button
          variant="secondary"
          size="sm"
          aria-label={`Edit ${label} cabin`}
          onClick={onEdit}
          disabled={editorOpen}
        >
          Edit
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        <div>
          <dt className="text-muted">Seat capacity</dt>
          <dd>{cabin.seatCount}</dd>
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
  );
}

type CabinEditor = { mode: 'create' } | { mode: 'edit'; cabin: SavedCabin };

export function FlightCabinSetup({
  flight,
  airports,
}: {
  flight: CreatedFlight;
  airports: ReferenceAirport[];
}) {
  const [cabins, setCabins] = useState<SavedCabin[]>([]);
  const [editor, setEditor] = useState<CabinEditor | null>(null);
  const [notice, setNotice] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const toast = useToast();
  const departure = airports.find((airport) => airport._id === flight.departureAirportId);
  const arrival = airports.find((airport) => airport._id === flight.arrivalAirportId);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  function openEditor(next: CabinEditor) {
    setNotice('');
    setEditor(next);
  }

  function onSaved(saved: SavedCabin) {
    setCabins((previous) =>
      previous.some((cabin) => cabin.id === saved.id)
        ? previous.map((cabin) => (cabin.id === saved.id ? saved : cabin))
        : [...previous, saved],
    );
    const message = `${CABINS[saved.cabinClass]} cabin saved.`;
    toast.success(message);
    setNotice(message);
    setEditor(null);
  }

  return (
    <div className="min-w-0 space-y-5">
      <Card className="space-y-3 border-success/25">
        <p className="flex items-center gap-2 text-sm font-semibold text-success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" /> Flight {flight.flightNumber} created
        </p>
        <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-medium">Departure {departure?.iata_code}</dt>
            <dd className="text-muted">
              <LocalDateTime utc={flight.departureTime} zone={departure?.time_zone ?? ''} />
            </dd>
          </div>
          <div>
            <dt className="font-medium">Arrival {arrival?.iata_code}</dt>
            <dd className="text-muted">
              <LocalDateTime utc={flight.arrivalTime} zone={arrival?.time_zone ?? ''} />
            </dd>
          </div>
        </dl>
      </Card>
      <section aria-labelledby="cabin-setup-title" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="cabin-setup-title"
              ref={heading}
              tabIndex={-1}
              className="text-xl font-semibold"
            >
              Cabin configuration
            </h2>
            <p className="mt-1 text-sm text-muted">
              {cabins.length} of {cabinClasses.length} classes saved
            </p>
          </div>
          <Button
            variant="secondary"
            disabled={editor !== null || cabins.length === cabinClasses.length}
            onClick={() => openEditor({ mode: 'create' })}
          >
            <Plus size={16} aria-hidden="true" /> Add cabin
          </Button>
        </div>
        {cabins.length > 0 && (
          <ul aria-label="Saved cabins" className="grid min-w-0 gap-3 sm:grid-cols-2">
            {cabins.map((cabin) => (
              <li key={cabin.id} className="min-w-0">
                <CabinSummary
                  cabin={cabin}
                  editorOpen={editor !== null}
                  onEdit={() => openEditor({ mode: 'edit', cabin })}
                />
              </li>
            ))}
          </ul>
        )}
        {editor && (
          <CabinSetupForm
            key={editor.mode === 'edit' ? editor.cabin.id : 'new'}
            cabin={editor.mode === 'edit' ? editor.cabin : undefined}
            cabins={cabins}
            flightId={flight.id}
            onClose={() => setEditor(null)}
            onSaved={onSaved}
          />
        )}
        {notice && (
          <p role="status" className="text-sm font-medium text-success">
            {notice}
          </p>
        )}
        {cabins.length > 0 && editor === null && (
          <div className="flex justify-end">
            <Link
              href={ROUTES.moderatorAirlineFlightDetail(flight.id)}
              prefetch={false}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Finish setup <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
