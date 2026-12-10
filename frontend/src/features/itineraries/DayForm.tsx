'use client';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, CitySelect, FormField, Input } from './ui';
import { useFormSubmit } from './useAction';

const schema = z.object({
  city: z.string().min(1, 'Choose a city'),
  title: z.string().max(200, 'The title can have at most 200 characters'),
});
type Values = z.infer<typeof schema>;

/** ITN-05: city (CitySelect) + title for one day. Used for adding AND editing a day. */
export function DayForm({
  initial,
  country,
  submitLabel,
  onSubmit,
  resetOnSuccess,
}: {
  initial?: Partial<Values>;
  country?: string; // CitySelect narrows to this country when the trip has exactly one
  submitLabel: string;
  onSubmit: (v: Values) => Promise<void>;
  resetOnSuccess?: boolean;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { city: initial?.city ?? '', title: initial?.title ?? '' },
  });
  const submit = useFormSubmit(form);
  const { errors, isSubmitting } = form.formState;
  return (
    <form
      noValidate
      className="space-y-3"
      onSubmit={submit(async (v) => {
        await onSubmit(v);
        if (resetOnSuccess) form.reset({ city: v.city, title: '' }); // keep city: consecutive days usually share it
      })}
    >
      <FormField label="City" error={errors.city?.message}>
        <Controller control={form.control} name="city"
          render={({ field }) => <CitySelect value={field.value} onChange={field.onChange} country={country} />} />
      </FormField>
      <FormField label="Day title (optional)" error={errors.title?.message}>
        <Controller control={form.control} name="title"
          render={({ field }) => <Input placeholder="e.g. Pyramids & Sphinx" {...field} onChange={(e) => field.onChange(e.target.value)} />} />
      </FormField>
      <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : submitLabel}</Button>
    </form>
  );
}
