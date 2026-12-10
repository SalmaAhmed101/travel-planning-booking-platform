'use client';
/** ITN-16: intercity transport costs (mode, from, to, amount, currency, day). */
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, CitySelect, CurrencySelect, FormField, Input, Select, useConfirm, useToast } from './ui';
import { itineraryApi } from './api';
import { useAction, useFormSubmit } from './useAction';
import { TRANSPORT_MODES, type TransportCost } from './types';
import { cityLabel } from './grouping';

const schema = z.object({
  mode: z.string().min(1, 'Choose a transport mode'),
  fromCity: z.string().min(1, 'Choose the departure city'),
  toCity: z.string().min(1, 'Choose the arrival city'),
  amount: z.string().refine((v) => v.trim() !== '' && Number.isFinite(Number(v)) && Number(v) >= 0, 'Enter an amount of 0 or more'),
  currency: z.string().min(1, 'Choose a currency'),
}).refine((v) => v.fromCity !== v.toCity, { path: ['toCity'], message: 'Departure and arrival cities must differ' });
type Values = z.infer<typeof schema>;

function TransportForm({ initial, defaultCurrency, submitLabel, onSubmit, onCancel }: {
  initial?: TransportCost; defaultCurrency: string; submitLabel: string;
  onSubmit: (v: Values) => Promise<void>; onCancel?: () => void;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      mode: initial?.mode ?? 'train', fromCity: initial?.fromCity ?? '', toCity: initial?.toCity ?? '',
      amount: initial ? String(initial.amount) : '', currency: initial?.currency ?? defaultCurrency,
    },
  });
  const submit = useFormSubmit(form);
  const { errors, isSubmitting } = form.formState;
  return (
    <form noValidate className="grid gap-3 sm:grid-cols-2" onSubmit={submit(async (v) => { await onSubmit(v); if (!initial) form.reset(); })}>
      <FormField label="Mode" error={errors.mode?.message}>
        <Controller control={form.control} name="mode" render={({ field }) => (
          <Select {...field} onChange={(e) => field.onChange(e.target.value)}>
            {TRANSPORT_MODES.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
          </Select>)} />
      </FormField>
      <FormField label="From city" error={errors.fromCity?.message}>
        <Controller control={form.control} name="fromCity" render={({ field }) => <CitySelect value={field.value} onChange={field.onChange} />} />
      </FormField>
      <FormField label="To city" error={errors.toCity?.message}>
        <Controller control={form.control} name="toCity" render={({ field }) => <CitySelect value={field.value} onChange={field.onChange} />} />
      </FormField>
      <FormField label="Amount" error={errors.amount?.message}>
        <Controller control={form.control} name="amount" render={({ field }) => (
          <Input type="number" min="0" step="0.01" inputMode="decimal" {...field} onChange={(e) => field.onChange(e.target.value)} />)} />
      </FormField>
      <FormField label="Currency" error={errors.currency?.message}>
        <Controller control={form.control} name="currency" render={({ field }) => <CurrencySelect value={field.value} onChange={field.onChange} />} />
      </FormField>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : submitLabel}</Button>
        {onCancel && <Button type="button" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

export function TransportPanel({ itineraryId, costs, defaultCurrency, onChanged }: {
  itineraryId: string; costs: TransportCost[]; defaultCurrency: string; onChanged: () => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const confirm = useConfirm();
  const toast = useToast();
  const run = useAction();
  return (
    <section aria-label="Transport costs" className="space-y-3">
      <h3 className="text-lg font-semibold">Transport between cities</h3>
      <ul className="space-y-2">
        {costs.map((c) => (
          <li key={c.id} className="rounded border border-gray-200 p-3">
            {editingId === c.id ? (
              <TransportForm initial={c} defaultCurrency={defaultCurrency} submitLabel="Save" onCancel={() => setEditingId(null)}
                onSubmit={async (v) => { await itineraryApi.updateTransport(c.id, v); toast.success('Transport cost saved.'); setEditingId(null); await onChanged(); }} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{c.mode}: {cityLabel(c.fromCity)} → {cityLabel(c.toCity)} · <strong>{c.amount} {c.currency}</strong></span>
                <span className="flex gap-2">
                  <Button type="button" onClick={() => setEditingId(c.id)}>Edit</Button>
                  <Button type="button" variant="danger" onClick={async () => {
                    const ok = await confirm({ title: 'Delete transport cost?', message: `${cityLabel(c.fromCity)} → ${cityLabel(c.toCity)} will be removed.`, confirmLabel: 'Delete', danger: true });
                    if (ok && (await run(() => itineraryApi.removeTransport(c.id), 'Transport cost deleted.')) !== undefined) await onChanged();
                  }}>Delete</Button>
                </span>
              </div>
            )}
          </li>
        ))}
        {costs.length === 0 && <li className="text-sm text-gray-500">No transport costs yet.</li>}
      </ul>
      <div className="rounded border border-dashed border-gray-300 p-3">
        <TransportForm defaultCurrency={defaultCurrency} submitLabel="Add transport cost"
          onSubmit={async (v) => { await itineraryApi.addTransport(itineraryId, v); toast.success('Transport cost added.'); await onChanged(); }} />
      </div>
    </section>
  );
}
