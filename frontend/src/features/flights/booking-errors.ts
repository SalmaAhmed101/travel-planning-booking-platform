import type { FieldPath, UseFormReturn } from 'react-hook-form';
import { ApiError } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import type { PassengerForm } from './booking-form';

type PassengerPath = FieldPath<PassengerForm>;

export function applyBookingFieldErrors(form: UseFormReturn<PassengerForm>, error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 400) return false;
  setFieldErrors(form, error);
  const { passengers } = form.getValues();
  let mapped = false;

  for (const detail of error.details ?? []) {
    const property = detail.property.replace(/\[(\d+)\]/g, '.$1');
    const match = /^passengers\.(\d+)\.(.+)$/.exec(property);
    if (!match || !passengers[Number(match[1])]) continue;
    let field = match[2];
    if (field === 'type') field = 'dateOfBirth';
    if (field.startsWith('outboundExtraBagWeightsKg')) field = 'outboundBags';
    if (field.startsWith('returnExtraBagWeightsKg')) field = 'returnBags';
    if (
      ![
        'firstName',
        'lastName',
        'passportNumber',
        'dateOfBirth',
        'outboundBags',
        'returnBags',
      ].includes(field)
    )
      continue;
    const message = Object.values(detail.constraints ?? {}).join(' ');
    if (!message) continue;
    form.setError(
      `passengers.${match[1]}.${field}` as PassengerPath,
      { type: 'server', message },
      { shouldFocus: !mapped },
    );
    mapped = true;
  }
  // Service-level errors name the affected passenger and leg but have no DTO path.
  if (!mapped) {
    const match = /^Passenger (\d+) (.*)$/.exec(error.message);
    const index = match ? Number(match[1]) - 1 : -1;
    if (!match || !passengers[index]) return false;
    const description = match[2];
    const field = /date of birth|type does not match/.test(description)
      ? 'dateOfBirth'
      : /extra bag/.test(description)
        ? description.includes('return')
          ? 'returnBags'
          : 'outboundBags'
        : null;
    if (!field) return false;
    form.setError(
      `passengers.${index}.${field}`,
      { type: 'server', message: error.message },
      { shouldFocus: true },
    );
    mapped = true;
  }
  return mapped;
}

export function bookingErrorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError && error.status < 500 ? error.message : fallback;
}
