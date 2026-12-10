// Owner: M4 (Req: HTL-11, HTL-12)
'use client';

import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { FormField } from '@/components/ui/FormField';
import { CitySelect } from '@/components/reference/CitySelect';
import { CountrySelect } from '@/components/reference/CountrySelect';
import { buildQuery, HotelSearchValues } from './search';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const schema = z
  .object({
    country: z.string(),
    city: z.string(),
    checkIn: z.string(),
    checkOut: z.string(),
    guests: z.string(),
    rooms: z.string(),
    minPrice: z.string(),
    maxPrice: z.string(),
    minRating: z.string(),
    sortBy: z.string(),
    order: z.string(),
  })
  .superRefine((v, ctx) => {
    const add = (path: keyof typeof v, message: string) =>
      ctx.addIssue({ code: 'custom', message, path: [path] });
    const today = format(new Date(), 'yyyy-MM-dd');

    if (!v.city && !v.country) add('country', 'Choose a country or a city');

    if (!DATE.test(v.checkIn)) add('checkIn', 'Choose a check-in date');
    else if (v.checkIn < today) add('checkIn', 'Check-in cannot be in the past');

    if (!DATE.test(v.checkOut)) add('checkOut', 'Choose a check-out date');
    else if (DATE.test(v.checkIn) && v.checkOut <= v.checkIn)
      add('checkOut', 'Check-out must be after check-in');

    const guests = Number(v.guests);
    if (!Number.isInteger(guests) || guests < 1 || guests > 100)
      add('guests', 'Guests must be a whole number from 1 to 100');

    const rooms = Number(v.rooms);
    if (!Number.isInteger(rooms) || rooms < 1 || rooms > 20)
      add('rooms', 'Rooms must be a whole number from 1 to 20');

    const min = v.minPrice === '' ? null : Number(v.minPrice);
    const max = v.maxPrice === '' ? null : Number(v.maxPrice);
    if (min !== null && (Number.isNaN(min) || min < 0))
      add('minPrice', 'Enter a price of 0 or more');
    if (max !== null && (Number.isNaN(max) || max < 0))
      add('maxPrice', 'Enter a price of 0 or more');
    if (min !== null && max !== null && !Number.isNaN(min) && !Number.isNaN(max) && min > max)
      add('maxPrice', 'Maximum price must not be lower than the minimum');
  });

type FormValues = z.infer<typeof schema>;

export function HotelSearchForm({ initial }: { initial: HotelSearchValues }) {
  const router = useRouter();
  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      country: initial.country ?? '',
      city: initial.city ?? '',
      checkIn: initial.checkIn ?? '',
      checkOut: initial.checkOut ?? '',
      guests: initial.guests ?? '2',
      rooms: initial.rooms ?? '1',
      minPrice: initial.minPrice ?? '',
      maxPrice: initial.maxPrice ?? '',
      minRating: initial.minRating ?? '',
      sortBy: initial.sortBy ?? '',
      order: initial.order ?? '',
    },
  });

  const country = watch('country');
  const sortBy = watch('sortBy');

  const onSubmit = (values: FormValues) => {
    const qs = buildQuery(values);
    router.push(`/hotels?${qs.toString()}`);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Country" htmlFor="country" error={errors.country?.message}>
          <Controller
            name="country"
            control={control}
            render={({ field }) => (
              <CountrySelect
                value={field.value}
                onChange={(val: string) => {
                  field.onChange(val);
                  setValue('city', '');
                }}
              />
            )}
          />
        </FormField>

        <FormField label="City" htmlFor="city" error={errors.city?.message}>
          <Controller
            name="city"
            control={control}
            render={({ field }) => (
              <CitySelect
                value={field.value}
                onChange={field.onChange}
                country={country || undefined}
              />
            )}
          />
        </FormField>

        <FormField label="Check-in" htmlFor="checkIn" error={errors.checkIn?.message}>
          <Input
            id="checkIn"
            type="date"
            hasError={!!errors.checkIn}
            {...register('checkIn')}
          />
        </FormField>

        <FormField label="Check-out" htmlFor="checkOut" error={errors.checkOut?.message}>
          <Input
            id="checkOut"
            type="date"
            hasError={!!errors.checkOut}
            {...register('checkOut')}
          />
        </FormField>

        <FormField label="Guests" htmlFor="guests" error={errors.guests?.message}>
          <Input
            id="guests"
            type="number"
            min={1}
            max={100}
            hasError={!!errors.guests}
            {...register('guests')}
          />
        </FormField>

        <FormField label="Rooms" htmlFor="rooms" error={errors.rooms?.message}>
          <Input
            id="rooms"
            type="number"
            min={1}
            max={20}
            hasError={!!errors.rooms}
            {...register('rooms')}
          />
        </FormField>
      </div>

      <div className="border-t border-border pt-4">
        <p className="mb-3 text-sm font-medium text-foreground">Filters and sorting</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <FormField label="Min price / night" htmlFor="minPrice" error={errors.minPrice?.message}>
            <Input
              id="minPrice"
              type="number"
              min={0}
              hasError={!!errors.minPrice}
              {...register('minPrice')}
            />
          </FormField>

          <FormField label="Max price / night" htmlFor="maxPrice" error={errors.maxPrice?.message}>
            <Input
              id="maxPrice"
              type="number"
              min={0}
              hasError={!!errors.maxPrice}
              {...register('maxPrice')}
            />
          </FormField>

          <FormField label="Minimum rating" htmlFor="minRating">
            <Select id="minRating" {...register('minRating')}>
              <option value="">Any</option>
              <option value="1">1+</option>
              <option value="2">2+</option>
              <option value="3">3+</option>
              <option value="4">4+</option>
              <option value="5">5</option>
            </Select>
          </FormField>

          <FormField label="Sort by" htmlFor="sortBy">
            <Select id="sortBy" {...register('sortBy')}>
              <option value="">Name</option>
              <option value="price">Price</option>
              <option value="rating">Rating</option>
            </Select>
          </FormField>

          <FormField label="Order" htmlFor="order">
            <Select id="order" disabled={!sortBy} {...register('order')}>
              <option value="">Default</option>
              <option value="asc">Low to high</option>
              <option value="desc">High to low</option>
            </Select>
          </FormField>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" size="lg">
          Search hotels
        </Button>
      </div>
    </form>
  );
}
