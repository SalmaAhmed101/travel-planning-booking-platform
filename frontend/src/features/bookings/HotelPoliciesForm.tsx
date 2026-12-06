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

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const hotelPoliciesSchema = z.object({
  checkInTime: z
    .string()
    .regex(HH_MM_REGEX, 'Use 24-hour HH:mm format (e.g. 15:00)'),
  checkOutTime: z
    .string()
    .regex(HH_MM_REGEX, 'Use 24-hour HH:mm format (e.g. 11:00)'),
  hotelNotes: z.string().max(1000).optional(),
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

type HotelPoliciesValues = z.infer<typeof hotelPoliciesSchema>;

export function HotelPoliciesForm({
  hotelId,
  initialPolicy,
}: {
  hotelId: string;
  initialPolicy: ProviderPolicyData;
}) {
  const toast = useToast();

  const form = useForm<HotelPoliciesValues>({
    resolver: zodResolver(hotelPoliciesSchema),
    defaultValues: {
      checkInTime: initialPolicy.checkInTime || '15:00',
      checkOutTime: initialPolicy.checkOutTime || '11:00',
      hotelNotes: initialPolicy.hotelNotes ?? '',
      cancellationTiers:
        initialPolicy.cancellationTiers?.length > 0
          ? initialPolicy.cancellationTiers.map((t) => ({
              minDaysBefore: t.minDaysBefore,
              refundPercentage: t.refundPercentage,
              description: t.description ?? '',
            }))
          : [
              {
                minDaysBefore: 7,
                refundPercentage: 100,
                description: 'Free cancellation',
              },
              {
                minDaysBefore: 2,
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
    control: form.control,
    name: 'cancellationTiers',
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await apiFetch(`/api/hotels/${hotelId}/policies`, {
        method: 'PUT',
        json: values,
      });
      toast.success('Hotel policies saved.');
    } catch (err) {
      setFieldErrors(form, err);
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to save hotel policies.',
      );
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {/* Check-in / Check-out (HTL-09) */}
      <Card className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Check-in &amp; Check-out Times
          </h2>
          <p className="text-xs text-muted">
            Standard times shown on your hotel page and guest booking summary.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Check-in Time (24h HH:mm)"
            required
            htmlFor="checkInTime"
            error={form.formState.errors.checkInTime?.message}
          >
            <Input
              id="checkInTime"
              type="time"
              hasError={Boolean(form.formState.errors.checkInTime)}
              {...form.register('checkInTime')}
            />
          </FormField>

          <FormField
            label="Check-out Time (24h HH:mm)"
            required
            htmlFor="checkOutTime"
            error={form.formState.errors.checkOutTime?.message}
          >
            <Input
              id="checkOutTime"
              type="time"
              hasError={Boolean(form.formState.errors.checkOutTime)}
              {...form.register('checkOutTime')}
            />
          </FormField>
        </div>

        <FormField
          label="Hotel Policy Notes (optional)"
          htmlFor="hotelNotes"
          error={form.formState.errors.hotelNotes?.message}
        >
          <TextArea
            id="hotelNotes"
            rows={2}
            placeholder="e.g. Early check-in subject to availability."
            {...form.register('hotelNotes')}
          />
        </FormField>
      </Card>

      {/* Cancellation Tiers (HTL-10) */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Cancellation &amp; Refund Tiers
            </h2>
            <p className="text-xs text-muted">
              Unique days-before-check-in thresholds (0+) and refund percentages
              (0–100%).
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
            const rowErr = form.formState.errors.cancellationTiers?.[index];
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
                      {...form.register(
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
                      {...form.register(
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
                      placeholder="e.g. Free cancellation up to 7 days prior"
                      {...form.register(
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
          label="Cancellation Notes (optional)"
          htmlFor="hotelCancelNotes"
          error={form.formState.errors.cancellationNotes?.message}
        >
          <TextArea
            id="hotelCancelNotes"
            rows={2}
            {...form.register('cancellationNotes')}
          />
        </FormField>

        {form.formState.errors.root?.message && (
          <p role="alert" className="text-xs font-medium text-danger">
            {form.formState.errors.root.message}
          </p>
        )}

        <Button
          type="submit"
          variant="primary"
          loading={form.formState.isSubmitting}
        >
          Save Hotel Policies
        </Button>
      </Card>
    </form>
  );
}