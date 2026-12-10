// Owner: M4 (Req: HTL-03)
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

const schema = z
  .object({
    roomNumber: z.string(),
    type: z.string(),
    beds: z.string(),
    maxOccupancy: z.string(),
    pricePerNight: z.string(),
  })
  .superRefine((v, ctx) => {
    const add = (path: keyof typeof v, message: string) =>
      ctx.addIssue({ code: 'custom', message, path: [path] });

    if (!v.roomNumber.trim()) add('roomNumber', 'Room number is required');
    else if (v.roomNumber.trim().length > 50) add('roomNumber', 'Use at most 50 characters');

    if (!v.type.trim()) add('type', 'Room type is required');
    else if (v.type.trim().length > 80) add('type', 'Use at most 80 characters');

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

export function AddRoomForm({ hotelId }: { hotelId: string }) {
  const router = useRouter();
  const toast = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      roomNumber: '',
      type: '',
      beds: '1',
      maxOccupancy: '2',
      pricePerNight: '',
    },
  });
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = form;

  const onSubmit = async (values: FormValues) => {
    try {
      await apiFetch(`/api/hotels/${hotelId}/rooms`, {
        method: 'POST',
        json: {
          roomNumber: values.roomNumber.trim(),
          type: values.type.trim(),
          beds: Number(values.beds),
          maxOccupancy: Number(values.maxOccupancy),
          pricePerNight: Number(values.pricePerNight),
        },
      });
      toast.success('Room added');
      reset();
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError('roomNumber', { type: 'server', message: err.message });
      } else {
        setFieldErrors(form, err);
      }
      toast.error(err instanceof ApiError ? err.message : 'Could not add the room');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <FormField label="Room number" htmlFor="roomNumber" error={errors.roomNumber?.message} required>
          <Input id="roomNumber" hasError={!!errors.roomNumber} {...register('roomNumber')} />
        </FormField>
        <FormField label="Type" htmlFor="type" error={errors.type?.message} required>
          <Input id="type" placeholder="Deluxe Double" hasError={!!errors.type} {...register('type')} />
        </FormField>
        <FormField label="Beds" htmlFor="beds" error={errors.beds?.message} required>
          <Input id="beds" type="number" min={1} max={20} hasError={!!errors.beds} {...register('beds')} />
        </FormField>
        <FormField label="Max guests" htmlFor="maxOccupancy" error={errors.maxOccupancy?.message} required>
          <Input
            id="maxOccupancy"
            type="number"
            min={1}
            max={20}
            hasError={!!errors.maxOccupancy}
            {...register('maxOccupancy')}
          />
        </FormField>
        <FormField label="Price / night" htmlFor="pricePerNight" error={errors.pricePerNight?.message} required>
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
          Add room
        </Button>
      </div>
    </form>
  );
}
