'use client';

import React from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { TextArea } from '@/components/ui/TextArea';
import { useToast } from '@/components/ui/toast';
import type { ProviderPolicyData } from './types';

const baggageSchema = z.object({
  extraBagFee: z
    .number({ message: 'Enter a valid fee' })
    .positive('Price per extra bag must be greater than 0'),
  maxExtraBags: z
    .number({ message: 'Enter a whole number' })
    .int('Must be a whole number')
    .min(0, 'Cannot be negative')
    .max(10, 'Maximum 10 extra bags'),
  extraKgFee: z
    .number({ message: 'Enter a valid fee' })
    .min(0, 'Cannot be negative'),
  maxExtraWeightKg: z
    .number({ message: 'Enter a valid weight' })
    .min(0, 'Cannot be negative')
    .max(100, 'Maximum 100 kg'),
  notes: z.string().max(500).optional(),
});

const cancellationSchema = z.object({
  cancellationTiers: z
    .array(
      z.object({
        minDaysBefore: z
          .number({ message: 'Enter whole days' })
          .int('Must be an integer')
          .min(0, 'Must be 0 or more'),
        refundPercentage: z
          .number({ message: 'Enter percentage' })
          .min(0, '0 to 100')
          .max(100, '0 to 100'),
        description: z.string().max(300).optional(),
      }),
    )
    .min(1, 'Add at least one cancellation tier'),
  cancellationNotes: z.string().max(1000).optional(),
});

type BaggageValues = z.infer<typeof baggageSchema>;
type CancellationValues = z.infer<typeof cancellationSchema>;

export function AirlinePoliciesForm({
  airlineId,
  initialPolicy,
}: {
  airlineId: string;
  initialPolicy: ProviderPolicyData;
}) {
  const toast = useToast();

  const baggageForm = useForm<BaggageValues>({
    resolver: zodResolver(baggageSchema),
    defaultValues: {
      extraBagFee: initialPolicy.baggagePolicy?.extraBagFee || 35,
      maxExtraBags: initialPolicy.baggagePolicy?.maxExtraBags ?? 3,
      extraKgFee: initialPolicy.baggagePolicy?.extraKgFee ?? 0,
      maxExtraWeightKg: initialPolicy.baggagePolicy?.maxExtraWeightKg ?? 23,
      notes: initialPolicy.baggagePolicy?.notes ?? '',
    },
  });

  const cancelForm = useForm<CancellationValues>({
    resolver: zodResolver(cancellationSchema),
    defaultValues: {
      cancellationTiers:
        initialPolicy.cancellationTiers?.length > 0
          ? initialPolicy.cancellationTiers.map((t) => ({
              minDaysBefore: t.minDaysBefore,
              refundPercentage: t.refundPercentage,
              description: t.description ?? '',
            }))
          : [
              {
                minDaysBefore: 14,
                refundPercentage: 100,
                description: 'Full refund',
              },
              {
                minDaysBefore: 3,
                refundPercentage: 50,
                description: '50% refund',
              },
              {
                minDaysBefore: 0,
                refundPercentage: 0,
                description: 'Non-refundable',
              },
            ],
      cancellationNotes: initialPolicy.cancellationNotes ?? '',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: cancelForm.control,
    name: 'cancellationTiers',
  });

  const onSaveBaggage = baggageForm.handleSubmit(async (values) => {
    try {
      await apiFetch(`/api/airlines/${airlineId}/baggage-policy`, {
        method: 'PUT',
        json: values,
      });
      toast.success('Airline extra-baggage policy saved.');
    } catch (err) {
      setFieldErrors(baggageForm, err);
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to save baggage policy.',
      );
    }
  });

  const onSaveCancellation = cancelForm.handleSubmit(async (values) => {
    try {
      await apiFetch(`/api/airlines/${airlineId}/cancellation-policy`, {
        method: 'PUT',
        json: values,
      });
      toast.success('Airline cancellation tiers saved.');
    } catch (err) {
      setFieldErrors(cancelForm, err);
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Failed to save cancellation tiers.',
      );
    }
  });

  return (
    <div className="space-y-6">
      {/* Extra-Baggage Policy (FLT-08) */}
      <Card>
        <form onSubmit={onSaveBaggage} className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Extra-Baggage Policy
            </h2>
            <p className="text-xs text-muted">
              Set the extra bag price (USD) and maximum extra bags allowed per
              passenger.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Price per Extra Bag (USD)"
              required
              htmlFor="extraBagFee"
              error={baggageForm.formState.errors.extraBagFee?.message}
            >
              <Input
                id="extraBagFee"
                type="number"
                step="0.01"
                min={0.01}
                hasError={Boolean(baggageForm.formState.errors.extraBagFee)}
                {...baggageForm.register('extraBagFee', { valueAsNumber: true })}
              />
            </FormField>

            <FormField
              label="Max Extra Bags per Passenger"
              required
              htmlFor="maxExtraBags"
              error={baggageForm.formState.errors.maxExtraBags?.message}
            >
              <Input
                id="maxExtraBags"
                type="number"
                min={0}
                max={10}
                hasError={Boolean(baggageForm.formState.errors.maxExtraBags)}
                {...baggageForm.register('maxExtraBags', {
                  valueAsNumber: true,
                })}
              />
            </FormField>

            <FormField
              label="Fee per Extra kg (optional, USD)"
              htmlFor="extraKgFee"
              error={baggageForm.formState.errors.extraKgFee?.message}
            >
              <Input
                id="extraKgFee"
                type="number"
                step="0.01"
                min={0}
                hasError={Boolean(baggageForm.formState.errors.extraKgFee)}
                {...baggageForm.register('extraKgFee', { valueAsNumber: true })}
              />
            </FormField>

            <FormField
              label="Max Weight per Extra Bag (kg)"
              htmlFor="maxExtraWeightKg"
              error={baggageForm.formState.errors.maxExtraWeightKg?.message}
            >
              <Input
                id="maxExtraWeightKg"
                type="number"
                min={0}
                max={100}
                hasError={Boolean(
                  baggageForm.formState.errors.maxExtraWeightKg,
                )}
                {...baggageForm.register('maxExtraWeightKg', {
                  valueAsNumber: true,
                })}
              />
            </FormField>
          </div>

          <FormField
            label="Baggage Notes (optional)"
            htmlFor="baggageNotes"
            error={baggageForm.formState.errors.notes?.message}
          >
            <TextArea
              id="baggageNotes"
              rows={2}
              {...baggageForm.register('notes')}
            />
          </FormField>

          {baggageForm.formState.errors.root?.message && (
            <p role="alert" className="text-xs font-medium text-danger">
              {baggageForm.formState.errors.root.message}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            loading={baggageForm.formState.isSubmitting}
          >
            Save Baggage Policy
          </Button>
        </form>
      </Card>

      {/* Cancellation Tiers (FLT-09) */}
      <Card>
        <form onSubmit={onSaveCancellation} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Cancellation &amp; Refund Tiers
              </h2>
              <p className="text-xs text-muted">
                Each tier needs a unique days-before-departure threshold (0+)
                and refund percentage (0–100%).
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                append({ minDaysBefore: 0, refundPercentage: 0, description: '' })
              }
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Tier</span>
            </Button>
          </div>

          <div className="space-y-3">
            {fields.map((field, index) => {
              const rowErr =
                cancelForm.formState.errors.cancellationTiers?.[index];
              return (
                <div
                  key={field.id}
                  className="grid gap-3 rounded-lg border border-border bg-surface-muted/40 p-3 sm:grid-cols-12 sm:items-end"
                >
                  <div className="sm:col-span-3">
                    <FormField
                      label="Min Days Before"
                      required
                      error={rowErr?.minDaysBefore?.message}
                    >
                      <Input
                        type="number"
                        min={0}
                        hasError={Boolean(rowErr?.minDaysBefore)}
                        {...cancelForm.register(
                          `cancellationTiers.${index}.minDaysBefore`,
                          { valueAsNumber: true },
                        )}
                      />
                    </FormField>
                  </div>

                  <div className="sm:col-span-3">
                    <FormField
                      label="Refund %"
                      required
                      error={rowErr?.refundPercentage?.message}
                    >
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        hasError={Boolean(rowErr?.refundPercentage)}
                        {...cancelForm.register(
                          `cancellationTiers.${index}.refundPercentage`,
                          { valueAsNumber: true },
                        )}
                      />
                    </FormField>
                  </div>

                  <div className="sm:col-span-5">
                    <FormField
                      label="Description"
                      error={rowErr?.description?.message}
                    >
                      <Input
                        placeholder="e.g. Full refund up to 14 days prior"
                        {...cancelForm.register(
                          `cancellationTiers.${index}.description`,
                        )}
                      />
                    </FormField>
                  </div>

                  <div className="sm:col-span-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={fields.length <= 1}
                      onClick={() => remove(index)}
                      aria-label="Remove tier"
                    >
                      <Trash2 className="h-4 w-4 text-danger" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <FormField
            label="Cancellation Policy Notes (optional)"
            htmlFor="airlineCancelNotes"
            error={cancelForm.formState.errors.cancellationNotes?.message}
          >
            <TextArea
              id="airlineCancelNotes"
              rows={2}
              {...cancelForm.register('cancellationNotes')}
            />
          </FormField>

          {cancelForm.formState.errors.root?.message && (
            <p role="alert" className="text-xs font-medium text-danger">
              {cancelForm.formState.errors.root.message}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            loading={cancelForm.formState.isSubmitting}
          >
            Save Cancellation Policy
          </Button>
        </form>
      </Card>
    </div>
  );
}