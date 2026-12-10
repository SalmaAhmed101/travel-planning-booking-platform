'use client';
/** ITN-14: budget entries per day (food, accommodation, in-city transport, activities + currency). */
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, CurrencySelect, FormField, Input, Select, useConfirm, useToast } from './ui';
import { itineraryApi } from './api';
import { useAction, useFormSubmit } from './useAction';
import { CATEGORIES, CATEGORY_LABEL, type BudgetEntry, type Category, type Day } from './types';

const schema = z.object({
  category: z.enum(CATEGORIES),
  amount: z.string().refine((v) => v.trim() !== '' && Number.isFinite(Number(v)) && Number(v) > 0, 'Enter an amount greater than 0'),
  currency: z.string().min(1, 'Choose a currency'),
});
type Values = z.infer<typeof schema>;

function BudgetForm({ initial, defaultCurrency, submitLabel, onSubmit, onCancel }: {
  initial?: BudgetEntry; defaultCurrency: string; submitLabel: string;
  onSubmit: (v: Values) => Promise<void>; onCancel?: () => void;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      category: (initial?.category ?? 'food') as Category,
      amount: initial ? String(initial.amount) : '',
      currency: initial?.currency ?? defaultCurrency,
    },
  });
  const submit = useFormSubmit(form);
  const { errors, isSubmitting } = form.formState;
  return (
    <form noValidate className="grid gap-3 sm:grid-cols-4" onSubmit={submit(async (v) => { await onSubmit(v); if (!initial) form.reset({ category: v.category, amount: '', currency: v.currency }); })}>
      <FormField label="Category" error={errors.category?.message}>
        <Controller control={form.control} name="category"
          render={({ field }) => (
            <Select {...field} onChange={(e) => field.onChange(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </Select>
          )} />
      </FormField>
      <FormField label="Amount" error={errors.amount?.message}>
        <Controller control={form.control} name="amount"
          render={({ field }) => <Input type="number" min="0" step="0.01" inputMode="decimal" {...field} onChange={(e) => field.onChange(e.target.value)} />} />
      </FormField>
      <FormField label="Currency" error={errors.currency?.message}>
        <Controller control={form.control} name="currency"
          render={({ field }) => <CurrencySelect value={field.value} onChange={field.onChange} />} />
      </FormField>
      <div className="flex items-end gap-2">
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : submitLabel}</Button>
        {onCancel && <Button type="button" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

export function BudgetPanel({ itineraryId, day, defaultCurrency, onChanged }: {
  itineraryId: string; day: Day; defaultCurrency: string; onChanged: () => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const confirm = useConfirm();
  const toast = useToast();
  const run = useAction();
  return (
    <section aria-label={`Budget for day ${day.dayNumber}`} className="space-y-3">
      <h4 className="font-semibold">Budget</h4>
      <ul className="space-y-2">
        {day.budgets.map((b) => (
          <li key={b.id} className="rounded border border-gray-200 p-2">
            {editingId === b.id ? (
              <BudgetForm initial={b} defaultCurrency={defaultCurrency} submitLabel="Save" onCancel={() => setEditingId(null)}
                onSubmit={async (v) => { await itineraryApi.updateBudget(b.id, v); toast.success('Budget entry saved.'); setEditingId(null); await onChanged(); }} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{CATEGORY_LABEL[b.category]}: <strong>{b.amount} {b.currency}</strong></span>
                <span className="flex gap-2">
                  <Button type="button" onClick={() => setEditingId(b.id)}>Edit</Button>
                  <Button type="button" variant="danger" onClick={async () => {
                    const ok = await confirm({ title: 'Delete budget entry?', message: `${CATEGORY_LABEL[b.category]} ${b.amount} ${b.currency} will be removed.`, confirmLabel: 'Delete', danger: true });
                    if (ok && (await run(() => itineraryApi.removeBudget(b.id), 'Budget entry deleted.')) !== undefined) await onChanged();
                  }}>Delete</Button>
                </span>
              </div>
            )}
          </li>
        ))}
        {day.budgets.length === 0 && <li className="text-sm text-gray-500">No budget entries for this day.</li>}
      </ul>
      <div className="rounded border border-dashed border-gray-300 p-3">
        <BudgetForm defaultCurrency={defaultCurrency} submitLabel="Add entry"
          onSubmit={async (v) => { await itineraryApi.addBudget(itineraryId, day.id, v); toast.success('Budget entry added.'); await onChanged(); }} />
      </div>
    </section>
  );
}
