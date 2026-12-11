'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ROUTES } from '@/lib/nav';
import {
  CABINS,
  editSearch,
  FILTER_FIELDS,
  TRIP_FIELDS,
  validateSearch,
  type SearchErrors,
  type SearchValues,
} from './search-query';
import type { ReferenceAirport } from './search-types';

type FormProps = { values: SearchValues; query: string; errors: SearchErrors };

function useSearchNavigation(query: string, initialErrors: SearchErrors) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [localErrors, setLocalErrors] = useState<SearchErrors>();
  return {
    pending,
    errors: localErrors ?? initialErrors,
    apply(params: URLSearchParams, roundTrip?: boolean) {
      const errors = validateSearch(params, roundTrip);
      if (Object.keys(errors).length) {
        setLocalErrors(errors);
        return;
      }
      setLocalErrors(undefined);
      startTransition(() => {
        if (params.toString() === query) router.refresh();
        else router.push(ROUTES.flights + '?' + params.toString());
      });
    },
  };
}

// The frozen shared AirportSelect currently has no options. Keep the same
// controlled selection contract while using server-loaded reference airports.
function FlightAirportSelect({
  field,
  value,
  onChange,
  airports,
  error,
}: {
  field: 'origin' | 'destination';
  value: string;
  onChange: (value: string) => void;
  airports: ReferenceAirport[];
  error?: string;
}) {
  const label = field === 'origin' ? 'Departure airport' : 'Arrival airport';
  const selected = airports.some((airport) => airport.iata_code === value) ? value : '';
  const message =
    error ?? (airports.length && value && !selected ? 'Choose a listed airport.' : undefined);
  return (
    <FormField label={label} htmlFor={field} error={message} className="min-w-0">
      <Select
        id={field}
        name={field}
        value={selected}
        onChange={(event) => onChange(event.target.value)}
        hasError={!!message}
        aria-invalid={!!message}
        disabled={!airports.length}
        required
      >
        <option value="">Select an airport</option>
        {airports.map((airport) => (
          <option key={airport.iata_code} value={airport.iata_code}>
            {airport.iata_code} · {airport.name}
            {airport.country_code ? ' (' + airport.country_code + ')' : ''}
          </option>
        ))}
      </Select>
    </FormField>
  );
}

export function FlightSearchForm({
  values,
  query,
  errors: initialErrors,
  airports,
  roundTrip,
}: FormProps & { airports: ReferenceAirport[]; roundTrip: boolean }) {
  const [isRoundTrip, setRoundTrip] = useState(roundTrip);
  const [origin, setOrigin] = useState(values.origin);
  const [destination, setDestination] = useState(values.destination);
  const { errors, pending, apply } = useSearchNavigation(query, initialErrors);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = editSearch(query, TRIP_FIELDS, new FormData(event.currentTarget));
    apply(params, isRoundTrip);
  }

  return (
    <Card className="relative shadow-sm" padding="lg">
      <form
        onSubmit={submit}
        noValidate
        aria-label="Flight search"
        aria-busy={pending}
        className="space-y-5"
      >
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Trip type</legend>
          {[false, true].map((isReturn) => (
            <label key={String(isReturn)} className="cursor-pointer">
              <input
                className="peer sr-only"
                type="radio"
                name="tripType"
                checked={isRoundTrip === isReturn}
                onChange={() => setRoundTrip(isReturn)}
              />
              <span className="inline-flex min-h-10 items-center rounded-lg border px-4 text-sm font-medium text-muted peer-checked:border-primary peer-checked:bg-secondary peer-checked:text-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary">
                {isReturn ? 'Round trip' : 'One way'}
              </span>
            </label>
          ))}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FlightAirportSelect
            field="origin"
            value={origin}
            onChange={setOrigin}
            airports={airports}
            error={errors.origin}
          />
          <FlightAirportSelect
            field="destination"
            value={destination}
            onChange={setDestination}
            airports={airports}
            error={errors.destination}
          />
          <FormField label="Departure date" htmlFor="departureDate" error={errors.departureDate}>
            <Input
              id="departureDate"
              name="departureDate"
              type="date"
              defaultValue={values.departureDate}
              required
              aria-invalid={!!errors.departureDate}
              hasError={!!errors.departureDate}
            />
          </FormField>
          {isRoundTrip && (
            <FormField label="Return date" htmlFor="returnDate" error={errors.returnDate}>
              <Input
                id="returnDate"
                name="returnDate"
                type="date"
                defaultValue={values.returnDate}
                required
                aria-invalid={!!errors.returnDate}
                hasError={!!errors.returnDate}
              />
            </FormField>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 border-t pt-5 sm:grid-cols-4">
          {(
            [
              ['adults', 'Adults', 'Ages 12+', 1],
              ['children', 'Children', 'Ages 2–11', 0],
              ['infants', 'Infants', 'Under 2', 0],
            ] as const
          ).map(([name, label, hint, min]) => (
            <FormField key={name} label={label} hint={hint} htmlFor={name} error={errors[name]}>
              <Input
                id={name}
                name={name}
                type="number"
                min={min}
                step={1}
                defaultValue={values[name]}
                required={name === 'adults'}
                hasError={!!errors[name]}
                aria-invalid={!!errors[name]}
              />
            </FormField>
          ))}
          <FormField label="Cabin class" htmlFor="cabinClass" error={errors.cabinClass}>
            <Select
              id="cabinClass"
              name="cabinClass"
              defaultValue={values.cabinClass}
              hasError={!!errors.cabinClass}
              aria-invalid={!!errors.cabinClass}
            >
              <option value="">Any cabin</option>
              {Object.entries(CABINS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <div className="flex justify-end">
          <Button
            className="w-full sm:w-auto"
            size="lg"
            type="submit"
            loading={pending}
            disabled={!airports.length}
          >
            <Search aria-hidden="true" size={18} /> Search flights
          </Button>
        </div>
      </form>
    </Card>
  );
}

const sortOptions = [
  ['departureTime:asc', 'Earliest departure'],
  ['departureTime:desc', 'Latest departure'],
  ['price:asc', 'Lowest price'],
  ['price:desc', 'Highest price'],
  ['duration:asc', 'Shortest duration'],
  ['duration:desc', 'Longest duration'],
];

export function FlightFiltersForm({ values, query, errors: initialErrors }: FormProps) {
  const { errors, pending, apply } = useSearchNavigation(query, initialErrors);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [sortBy, order] = String(form.get('sort')).split(':');
    form.set('sortBy', sortBy);
    form.set('order', order);
    apply(editSearch(query, FILTER_FIELDS, form));
  }

  return (
    <Card padding="sm">
      <form
        onSubmit={submit}
        noValidate
        aria-label="Filter and sort flight results"
        aria-busy={pending}
      >
        <p className="mb-3 text-sm text-muted">
          Price per seated traveler in the platform currency
          {values.returnDate ? ', for both flights combined' : ''}.
        </p>
        <div className="grid grid-cols-2 items-start gap-3 md:grid-cols-[1fr_1fr_1.35fr_auto]">
          {(
            [
              ['minPrice', 'Minimum price'],
              ['maxPrice', 'Maximum price'],
            ] as const
          ).map(([name, label]) => (
            <FormField key={name} label={label} htmlFor={name} error={errors[name]}>
              <Input
                id={name}
                name={name}
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                defaultValue={values[name]}
                hasError={!!errors[name]}
                aria-invalid={!!errors[name]}
              />
            </FormField>
          ))}
          <FormField label="Sort by" htmlFor="flightSort" error={errors.sortBy}>
            <Select
              id="flightSort"
              name="sort"
              defaultValue={values.sortBy + ':' + values.order}
              hasError={!!errors.sortBy}
              aria-invalid={!!errors.sortBy}
            >
              {sortOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </FormField>
          <Button className="mt-[1.625rem]" variant="secondary" type="submit" loading={pending}>
            Apply filters
          </Button>
        </div>
        {errors.page && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {errors.page} Applying filters resets to page 1.
          </p>
        )}
      </form>
    </Card>
  );
}
