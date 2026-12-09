'use client';
/** ITN-01: create + edit (title max 100, multi-country, start date). */
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { Button, CountrySelect, FormField, Input } from './ui';
import { itineraryApi } from './api';
import { useFormSubmit } from './useAction';
import { useToast } from './ui';
import { MAX_TITLE } from './types';

const schema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(MAX_TITLE, `Title can have at most ${MAX_TITLE} characters`),
  countries: z.array(z.string()).min(1, 'Choose at least one country'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a start date'),
});
type Values = z.infer<typeof schema>;

export function ItineraryForm({
  mode,
  itineraryId,
  initial,
  onSaved,
}: {
  mode: 'create' | 'edit';
  itineraryId?: string;
  initial?: Partial<Values>;
  onSaved?: () => void | Promise<void>;
}) {
  const router = useRouter();
  const toast = useToast();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { title: initial?.title ?? '', countries: initial?.countries ?? [], startDate: initial?.startDate ?? '' },
  });
  const submit = useFormSubmit(form);
  const { errors, isSubmitting } = form.formState;

  const onSubmit = submit(async (v) => {
    if (mode === 'create') {
      const created = await itineraryApi.create(v);
      toast.success('Itinerary created. Now add your days.');
      router.push(`/itineraries/${created.id}/edit`);
    } else if (itineraryId) {
      await itineraryApi.update(itineraryId, v);
      toast.success('Itinerary details saved.');
      await onSaved?.();
    }
  });

const titleLen = (useWatch({ control: form.control, name: 'title' }) ?? '').length;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <FormField label="Title" error={errors.title?.message}>
        <Controller
          control={form.control}
          name="title"
          render={({ field }) => (
            <Input
              {...field}
              maxLength={MAX_TITLE}
              placeholder="e.g. 10 days in Italy"
              onChange={(e) => field.onChange(e.target.value)}
            />
          )}
        />
      </FormField>
      <p className="-mt-2 text-xs text-gray-500">{titleLen}/{MAX_TITLE}</p>

      <FormField label="Countries" error={errors.countries?.message as string | undefined}>
        <Controller
          control={form.control}
          name="countries"
          render={({ field }) => <CountrySelect multiple value={field.value} onChange={field.onChange} />}
        />
      </FormField>

      <FormField label="Start date" error={errors.startDate?.message}>
        <Controller
          control={form.control}
          name="startDate"
          render={({ field }) => (
            <Input type="date" {...field} onChange={(e) => field.onChange(e.target.value)} />
          )}
        />
      </FormField>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : mode === 'create' ? 'Create itinerary' : 'Save details'}
        </Button>
        {mode === 'create' && (
          <Button type="button" onClick={() => router.push('/itineraries')}>Cancel</Button>
        )}
      </div>
    </form>
  );
}
