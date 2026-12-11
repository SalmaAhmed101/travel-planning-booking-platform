// Owner: M4 (Req: HTL-01, GEN-08)
'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { TextArea } from '@/components/ui/TextArea';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import { ImageUploader } from '@/features/community/ImageUploader';
import { ApiError, apiFetch } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import { ROUTES } from '@/lib/nav';
import type { UploadedImage } from '@/lib/types';
import { HotelCitySelect, HotelCountrySelect } from './HotelLocationFields';
import {
  amenityLabel,
  COMMON_AMENITIES,
  HotelProfileValues,
  hotelProfileSchema,
  MAX_HOTEL_PHOTOS,
  photoIdFromUrl,
  photoSelectionError,
} from './hotel-profile';

type Pending = UploadedImage & { file: File };

type Props =
  | { mode: 'edit'; hotelId: string; initial: HotelProfileValues; photos: string[] }
  | { mode: 'create' };

const EMPTY: HotelProfileValues = {
  name: '',
  address: '',
  country_code: '',
  city_id: '',
  description: '',
  starClass: '3',
  amenities: [],
};

function uploadPhoto(hotelId: string, file: File) {
  const body = new FormData();
  body.append('file', file);
  return apiFetch<{ id: string; url: string }>(`/api/hotels/${hotelId}/photos`, {
    method: 'POST',
    body,
  });
}

export function HotelProfileForm(props: Props) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const isEdit = props.mode === 'edit';

  const initial = isEdit ? props.initial : EMPTY;
  const form = useForm<HotelProfileValues>({
    resolver: zodResolver(hotelProfileSchema),
    defaultValues: initial,
  });
  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form;
  const country = watch('country_code');

  // Edit mode: photos already stored on the hotel. Create mode: files waiting for the hotel to exist.
  const [saved, setSaved] = useState<UploadedImage[]>(
    isEdit
      ? props.photos.map((url) => ({ id: photoIdFromUrl(url), url, filename: photoIdFromUrl(url) }))
      : [],
  );
  const [pending, setPending] = useState<Pending[]>([]);
  const pendingRef = useRef<Pending[]>([]);
  pendingRef.current = pending;
  useEffect(
    () => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.url)),
    [],
  );

  const photos: UploadedImage[] = isEdit ? saved : pending;

  const onUpload = async (files: File[]) => {
    const room = MAX_HOTEL_PHOTOS - photos.length;
    const accepted: File[] = [];
    for (const file of files) {
      const problem = photoSelectionError(file);
      if (problem) toast.error(problem);
      else accepted.push(file);
    }
    const batch = accepted.slice(0, Math.max(room, 0));
    if (accepted.length > batch.length) toast.error(`A hotel can have at most ${MAX_HOTEL_PHOTOS} photos`);

    if (!isEdit) {
      setPending((prev) => [
        ...prev,
        ...batch.map((file) => ({
          id: `pending-${file.name}-${file.size}-${file.lastModified}`,
          url: URL.createObjectURL(file),
          filename: file.name,
          file,
        })),
      ]);
      return;
    }
    for (const file of batch) {
      try {
        const added = await uploadPhoto(props.hotelId, file);
        setSaved((prev) => [...prev, { id: added.id, url: added.url, filename: added.id }]);
        toast.success('Photo added');
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : `Could not upload ${file.name}`);
      }
    }
    router.refresh();
  };

  const onRemove = async (id: string) => {
    if (!isEdit) {
      setPending((prev) => {
        prev.filter((p) => p.id === id).forEach((p) => URL.revokeObjectURL(p.url));
        return prev.filter((p) => p.id !== id);
      });
      return;
    }
    const ok = await confirm({
      title: 'Remove this photo?',
      message: 'The photo will be deleted from your hotel page.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/hotels/${props.hotelId}/photos/${id}`, { method: 'DELETE' });
      setSaved((prev) => prev.filter((p) => p.id !== id));
      toast.success('Photo removed');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not remove the photo');
    }
  };

  const onSubmit = async (values: HotelProfileValues) => {
    const payload = {
      name: values.name.trim(),
      address: values.address.trim(),
      country_code: values.country_code,
      city_id: values.city_id,
      description: values.description,
      starClass: Number(values.starClass),
      amenities: values.amenities,
    };
    try {
      if (isEdit) {
        await apiFetch(`/api/hotels/${props.hotelId}`, { method: 'PATCH', json: payload });
        toast.success('Hotel profile saved');
        router.refresh();
        return;
      }
      const created = await apiFetch<{ _id: string }>('/api/hotels', { method: 'POST', json: payload });
      let failed = 0;
      for (const p of pending) {
        try {
          await uploadPhoto(created._id, p.file);
        } catch {
          failed += 1;
        }
      }
      if (failed > 0) {
        toast.error(
          `Hotel created, but ${failed} photo${failed === 1 ? '' : 's'} could not be uploaded. The hotel moderator can add them from the hotel profile.`,
        );
      } else {
        toast.success('Hotel created');
      }
      router.push(ROUTES.adminProviders);
    } catch (err) {
      setFieldErrors(form, err);
      toast.error(err instanceof ApiError ? err.message : 'Could not save the hotel');
    }
  };

  const amenityOptions = Array.from(new Set([...COMMON_AMENITIES, ...initial.amenities]));

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Hotel name" htmlFor="name" required error={errors.name?.message} className="sm:col-span-2">
            <Input id="name" maxLength={120} hasError={!!errors.name} {...register('name')} />
          </FormField>

          <FormField label="Address" htmlFor="address" required error={errors.address?.message} className="sm:col-span-2">
            <Input id="address" maxLength={250} hasError={!!errors.address} {...register('address')} />
          </FormField>

          <FormField label="Country" htmlFor="country_code" required error={errors.country_code?.message}>
            <Controller
              control={control}
              name="country_code"
              render={({ field }) => (
                <HotelCountrySelect
                  value={field.value}
                  hasError={!!errors.country_code}
                  onChange={(val: string) => {
                    field.onChange(val);
                    setValue('city_id', '');
                  }}
                />
              )}
            />
          </FormField>

          <FormField label="City" htmlFor="city_id" required error={errors.city_id?.message}>
            <Controller
              control={control}
              name="city_id"
              render={({ field }) => (
                <HotelCitySelect
                  value={field.value}
                  hasError={!!errors.city_id}
                  onChange={field.onChange}
                  country={country || undefined}
                />
              )}
            />
          </FormField>

          <FormField label="Star class" htmlFor="starClass" required error={errors.starClass?.message}>
            <Select id="starClass" hasError={!!errors.starClass} {...register('starClass')}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} star{n === 1 ? '' : 's'}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Description" htmlFor="description" error={errors.description?.message} className="sm:col-span-2">
            <TextArea id="description" rows={5} maxLength={2000} hasError={!!errors.description} {...register('description')} />
          </FormField>
        </div>
      </Card>

      <Card>
        <fieldset>
          <legend className="mb-3 text-sm font-medium text-foreground">Amenities</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {amenityOptions.map((key) => (
              <Checkbox
                key={key}
                id={`amenity-${key}`}
                value={key}
                label={amenityLabel(key)}
                {...register('amenities')}
              />
            ))}
          </div>
        </fieldset>
      </Card>

      <Card>
        <h2 className="text-sm font-medium text-foreground">Photos</h2>
        <p className="mb-3 mt-1 text-xs text-muted">
          JPG or PNG, up to 5 MB each, at most {MAX_HOTEL_PHOTOS} photos ({photos.length} added).
          {!isEdit && ' Photos are uploaded when you create the hotel.'}
        </p>
        <ImageUploader value={photos} onUpload={onUpload} onRemove={onRemove} max={MAX_HOTEL_PHOTOS} />
      </Card>

      {errors.root?.message && (
        <p role="alert" className="text-sm font-medium text-danger">
          {errors.root.message}
        </p>
      )}

      <div className="flex justify-end">
        <Button type="submit" loading={isSubmitting}>
          {isEdit ? 'Save changes' : 'Create hotel'}
        </Button>
      </div>
    </form>
  );
}
