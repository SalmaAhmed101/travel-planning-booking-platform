'use client';
/** ITN-10 (activities: add / edit / delete) + ITN-12 (images, max 5, remove). */
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, FormField, ImageUploader, Input, TextArea, useConfirm, useToast } from './ui';
import { itineraryApi } from './api';
import { useAction, useFormSubmit } from './useAction';
import { MAX_ACTIVITY_IMAGES, type Activity, type Day } from './types';

const TIME = /^$|^([01]\d|2[0-3]):[0-5]\d$/;
const schema = z
  .object({
    name: z.string().trim().min(1, 'Activity name is required').max(120, 'Name can have at most 120 characters'),
    description: z.string().max(1000, 'Description can have at most 1000 characters'),
    startTime: z.string().regex(TIME, 'Use a 24-hour time like 09:30'),
    endTime: z.string().regex(TIME, 'Use a 24-hour time like 11:00'),
    location: z.string().max(200, 'Location can have at most 200 characters'),
  })
  .refine((v) => !v.startTime || !v.endTime || v.endTime > v.startTime, { path: ['endTime'], message: 'End time must be after start time' });
type Values = z.infer<typeof schema>;

function ActivityForm({ initial, submitLabel, onSubmit, onCancel }: {
  initial?: Activity; submitLabel: string; onSubmit: (v: Values) => Promise<void>; onCancel?: () => void;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: initial?.name ?? '', description: initial?.description ?? '',
      startTime: initial?.startTime ?? '', endTime: initial?.endTime ?? '', location: initial?.location ?? '',
    },
  });
  const submit = useFormSubmit(form);
  const { errors, isSubmitting } = form.formState;
  const text = (name: keyof Values, label: string, props: Record<string, unknown> = {}) => (
    <FormField label={label} error={errors[name]?.message}>
      <Controller control={form.control} name={name}
        render={({ field }) => <Input {...field} {...props} onChange={(e) => field.onChange(e.target.value)} />} />
    </FormField>
  );
  return (
    <form noValidate className="space-y-3" onSubmit={submit(async (v) => { await onSubmit(v); if (!initial) form.reset(); })}>
      {text('name', 'Activity name')}
      <FormField label="Description" error={errors.description?.message}>
        <Controller control={form.control} name="description"
          render={({ field }) => <TextArea rows={2} {...field} onChange={(e) => field.onChange(e.target.value)} />} />
      </FormField>
      {text('location', 'Location (optional)')}
      <div className="grid gap-3 sm:grid-cols-2">
        {text('startTime', 'Start time (optional)', { type: 'time' })}
        {text('endTime', 'End time (optional)', { type: 'time' })}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : submitLabel}</Button>
        {onCancel && <Button type="button" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

function ActivityItem({ itineraryId, activity, onChanged }: { itineraryId: string; activity: Activity; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const run = useAction();
  void itineraryId;
  return (
    <li className="rounded border border-gray-200 p-3">
      {editing ? (
        <ActivityForm initial={activity} submitLabel="Save activity" onCancel={() => setEditing(false)}
          onSubmit={async (v) => { await itineraryApi.updateActivity(activity.id, v); toast.success('Activity saved.'); setEditing(false); await onChanged(); }} />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-medium">
                {activity.startTime && <span className="mr-2 text-gray-500">{activity.startTime}{activity.endTime ? `–${activity.endTime}` : ''}</span>}
                {activity.name}
              </p>
              {activity.location && <p className="text-sm text-gray-500">{activity.location}</p>}
              {activity.description && <p className="text-sm text-gray-600">{activity.description}</p>}
            </div>
            <div className="flex gap-2">
              <Button type="button" onClick={() => setEditing(true)}>Edit</Button>
              <Button type="button" variant="danger" onClick={async () => {
                const ok = await confirm({ title: 'Delete activity?', message: `"${activity.name}" will be removed from this day.`, confirmLabel: 'Delete', danger: true });
                if (!ok) return;
                if ((await run(() => itineraryApi.removeActivity(activity.id), 'Activity deleted.')) !== undefined) await onChanged();
              }}>Delete</Button>
            </div>
          </div>
          <div className="mt-3">
            {/* throws bubble up so the uploader shows the backend's error message (GEN-08) */}
            <ImageUploader
              value={activity.images}
              max={MAX_ACTIVITY_IMAGES}
              onUpload={async (files) => { await itineraryApi.uploadActivityImages(activity.id, files); toast.success('Image uploaded.'); await onChanged(); }}
              onRemove={async (id) => { await itineraryApi.removeActivityImage(activity.id, id); toast.success('Image removed.'); await onChanged(); }}
            />
          </div>
        </>
      )}
    </li>
  );
}

export function ActivityPanel({ itineraryId, day, onChanged }: { itineraryId: string; day: Day; onChanged: () => Promise<void> }) {
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  return (
    <section aria-label={`Activities for day ${day.dayNumber}`} className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold">Activities</h4>
        <Button type="button" onClick={() => setAdding((a) => !a)}>{adding ? 'Close' : 'Add activity'}</Button>
      </div>
      {adding && (
        <div className="rounded border border-dashed border-gray-300 p-3">
          <ActivityForm submitLabel="Add activity"
            onSubmit={async (v) => { await itineraryApi.addActivity(itineraryId, day.id, v); toast.success('Activity added.'); await onChanged(); }} />
        </div>
      )}
      {day.activities.length === 0 && !adding && <p className="text-sm text-gray-500">No activities yet for this day.</p>}
      <ul className="space-y-3">
        {day.activities.map((a) => <ActivityItem key={a.id} itineraryId={itineraryId} activity={a} onChanged={onChanged} />)}
      </ul>
    </section>
  );
}
