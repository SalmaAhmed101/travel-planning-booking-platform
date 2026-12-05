'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, type UseFormReturn } from 'react-hook-form';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Money } from '@/components/ui/Money';
import { extraBagsFor, passengerLabels, type PassengerForm } from './booking-form';
import type { BookingLeg, BookingSelection } from './booking-types';

function ExtraBags({
  index,
  leg,
  form,
}: {
  index: number;
  leg: BookingLeg;
  form: UseFormReturn<PassengerForm>;
}) {
  const isOutbound = leg.name === 'outbound';
  const field = isOutbound ? 'outboundBags' : 'returnBags';
  const name = `passengers.${index}.${field}` as const;
  const { fields, append, remove } = useFieldArray({ name, control: form.control });
  const error = form.formState.errors.passengers?.[index]?.[field];
  const policy = extraBagsFor(leg);
  const heading = isOutbound ? 'Outbound baggage' : 'Return baggage';
  const { freeBaggageCount, maxBagWeightKg } = leg.cabin;

  return (
    <section
      className="space-y-3 rounded-lg border bg-surface-muted px-4 py-3"
      aria-label={heading}
    >
      <div>
        <h4 className="font-medium">{heading}</h4>
        <p className="mt-1 text-sm text-muted">
          {freeBaggageCount === 0
            ? 'No checked bags included'
            : `${freeBaggageCount} included checked ${freeBaggageCount === 1 ? 'bag' : 'bags'} · up to ${maxBagWeightKg} kg each`}
        </p>
        {policy ? (
          <>
            <p className="mt-1 text-sm text-muted">
              Up to {policy.maxExtraBags} extra {policy.maxExtraBags === 1 ? 'bag' : 'bags'} ·{' '}
              <Money amount={policy.extraBagFee} currency={policy.currency} /> per bag ·{' '}
              {policy.maxWeightKg} kg max each
            </p>
            {policy.notes && (
              <p className="mt-1 whitespace-pre-line text-sm text-muted">{policy.notes}</p>
            )}
          </>
        ) : (
          <p className="mt-1 text-sm text-muted">Extra baggage is unavailable for this cabin.</p>
        )}
      </div>
      {fields.map((bag, bagIndex) => {
        const id = `passenger-${index + 1}-${field}-${bagIndex + 1}`;
        const message = error?.[bagIndex]?.weightKg?.message;
        return (
          <div key={bag.id} className="flex items-start gap-2">
            <FormField
              className="min-w-0 flex-1"
              htmlFor={id}
              label={`Extra bag ${bagIndex + 1} weight (kg)`}
              error={message}
              required
            >
              <Input
                {...form.register(`${name}.${bagIndex}.weightKg`)}
                id={id}
                type="number"
                step="any"
                inputMode="decimal"
                max={policy?.maxWeightKg}
                aria-invalid={!!message}
                hasError={!!message}
              />
            </FormField>
            <Button
              type="button"
              variant="ghost"
              className="mt-6 shrink-0"
              onClick={() => remove(bagIndex)}
              aria-label={`Remove ${leg.name} extra bag ${bagIndex + 1} for passenger ${index + 1}`}
            >
              <Trash2 size={17} aria-hidden="true" />
            </Button>
          </div>
        );
      })}
      {(error?.root?.message ?? error?.message) && (
        <p className="text-sm text-danger" role="alert">
          {error?.root?.message ?? error?.message}
        </p>
      )}
      {policy && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={fields.length >= policy.maxExtraBags}
          onClick={() => {
            form.clearErrors(name);
            append({ weightKg: '' });
          }}
          aria-label={`Add ${leg.name} extra bag for passenger ${index + 1}`}
        >
          <Plus size={15} aria-hidden="true" /> Add extra bag
        </Button>
      )}
    </section>
  );
}

const travelerFields = [
  { key: 'firstName', label: 'First name', type: 'text', autoComplete: 'given-name' },
  { key: 'lastName', label: 'Last name', type: 'text', autoComplete: 'family-name' },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date', autoComplete: 'bday' },
  { key: 'passportNumber', label: 'Passport or ID number', type: 'text', autoComplete: 'off' },
] as const;

export function PassengerFields({
  selection,
  form,
}: {
  selection: BookingSelection;
  form: UseFormReturn<PassengerForm>;
}) {
  return selection.passengerTypes.map((type, index) => (
    <Card key={index} className="space-y-4">
      <h3 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
        Passenger {index + 1}
        <Badge variant="primary">{passengerLabels[type]}</Badge>
      </h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {travelerFields.map(({ key, label, type, autoComplete }) => {
          const id = `passenger-${index + 1}-${key}`;
          const error = form.formState.errors.passengers?.[index]?.[key]?.message;
          return (
            <FormField key={key} label={label} htmlFor={id} error={error} required>
              <Input
                {...form.register(`passengers.${index}.${key}`)}
                id={id}
                type={type}
                autoComplete={
                  autoComplete === 'off'
                    ? autoComplete
                    : `section-passenger${index + 1} ${autoComplete}`
                }
                max={key === 'dateOfBirth' ? new Date().toISOString().slice(0, 10) : undefined}
                aria-invalid={!!error}
                aria-required="true"
                hasError={!!error}
              />
            </FormField>
          );
        })}
      </div>
      <div className={`grid gap-3 ${selection.returnLeg ? 'sm:grid-cols-2' : ''}`}>
        <ExtraBags index={index} leg={selection.outbound} form={form} />
        {selection.returnLeg && <ExtraBags index={index} leg={selection.returnLeg} form={form} />}
      </div>
    </Card>
  ));
}
