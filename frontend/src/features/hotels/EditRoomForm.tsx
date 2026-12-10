// Owner: M4 (Req: HTL-05)
'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ApiError, apiFetch } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { ModeratorRoom } from './moderator-types';

const schema = z
  .object({
    beds: z.string(),
    maxOccupancy: z.string(),
    pricePerNight: z.string(),
  })
  .superRefine((v, ctx) => {
    const add = (path: keyof typeof v, message: string) =>
      ctx.addIssue({ code: 'custom', message, path: [path] });

    const beds = Number(v.beds);
    if (v.beds === '' || !Number.isInteger(beds) || beds < 1 || beds > 20)
      add('beds', 'Beds must be a whole number from 1 to 20');

    const occ = Number(v.maxOccupancy);
    if (v.maxOccupancy === '' || !Number.isInteger(occ) || occ < 1 || occ > 20)
      add('maxOccupancy', 'Occupancy must be a whole number from 1 to 20');

    const price = Number(v.pricePerNight);
    if (v.pricePerNight === '' || Number.isNaN(price) || price <= 0)
      add('pricePerNight', 'Price must be greater than 0');
    else if (price > 1000000) add('pricePerNight', 'Price must be at most 1,000,000');
    else if (!/^\d+(\.\d{1,2})?$/.test(v.pricePerNight.trim()))
      add('pricePerNight', 'Use at most 2 decimal places');
  });

type FormValues = z.infer<typeof schema>;

export function EditRoomForm({ hotelId, room }: { hotelId: string; room: ModeratorRoom }) {
  const router = useRouter();
  const toast = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      beds: String(room.beds),
      maxOccupancy: String(room.maxOccupancy),
      pricePerNight: String(room.pricePerNight),
    },
  });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = form;

  const onSubmit = async (values: FormValues) => {
    try {
      await apiFetch(`/api/hotels/${hotelId}/rooms/${room._id}`, {
        method: 'PATCH',
        json: {
          beds: Number(values.beds),
          maxOccupancy: Number(values.maxOccupancy),
          pricePerNight: Number(values.pricePerNight),
        },
      });
      toast.success('Room updated');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // e.g. lowering the occupancy while the room has confirmed reservations
        setError('maxOccupancy', { type: 'server', message: err.message });
      } else {
        setFieldErrors(form, err);
      }
      toast.error(err instanceof ApiError ? err.message : 'Could not update the room');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Beds" htmlFor="beds" error={errors.beds?.message}>
          <Input id="beds" type="number" min={1} max={20} hasError={!!errors.beds} {...register('beds')} />
        </FormField>
        <FormField label="Max guests" htmlFor="maxOccupancy" error={errors.maxOccupancy?.message}>
          <Input
            id="maxOccupancy"
            type="number"
            min={1}
            max={20}
            hasError={!!errors.maxOccupancy}
            {...register('maxOccupancy')}
          />
        </FormField>
        <FormField label="Price / night" htmlFor="pricePerNight" error={errors.pricePerNight?.message}>
          <Input
            id="pricePerNight"
            type="number"
            min={0}
            step="0.01"
            hasError={!!errors.pricePerNight}
            {...register('pricePerNight')}
          />
        </FormField>
      </div>

      {errors.root?.message && (
        <p role="alert" className="text-sm font-medium text-danger">
          {errors.root.message}
        </p>
      )}

      <div className="flex justify-end">
        <Button type="submit" loading={isSubmitting}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
