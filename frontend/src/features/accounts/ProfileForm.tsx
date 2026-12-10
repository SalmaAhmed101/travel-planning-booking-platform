// Owner: M2 (Req: ACC-09)
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import { useSession } from '@/lib/use-session';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/toast';
import type { AccountProfile } from './account-types';

// Same rules as the backend UpdateProfileDto; the backend stays the authority.
const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, 'Name cannot be empty')
    .max(100, 'Name must be 100 characters or fewer'),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\+?[0-9][0-9\s-]{6,19}$/.test(v), {
      message: 'Phone number must contain 7 to 20 digits, optionally starting with +',
    }),
  preferredCurrency: z.string().length(3, 'Choose a currency'),
});

type ProfileValues = z.infer<typeof profileSchema>;

export function ProfileForm({
  profile,
  currencies,
}: {
  profile: AccountProfile;
  currencies: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useSession();
  const [saved, setSaved] = useState(false);

  // keep the saved currency selectable even if it is not in the list
  const currencyOptions = currencies.includes(profile.preferredCurrency)
    ? currencies
    : [profile.preferredCurrency, ...currencies].filter(Boolean);

  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: profile.fullName,
      phone: profile.phone ?? '',
      preferredCurrency: profile.preferredCurrency,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setSaved(false);
    try {
      const updated = await apiFetch<AccountProfile>('/api/users/me', {
        method: 'PATCH',
        json: {
          fullName: values.fullName,
          phone: values.phone === '' ? null : values.phone,
          preferredCurrency: values.preferredCurrency,
        },
      });
      form.reset({
        fullName: updated.fullName,
        phone: updated.phone ?? '',
        preferredCurrency: updated.preferredCurrency,
      });
      setSaved(true);
      toast.success('Profile saved.');
      await refresh(); // the header shows the new name
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setFieldErrors(form, err);
      } else {
        form.setError('root', {
          type: 'server',
          message: 'Your profile could not be saved. Please try again.',
        });
      }
    }
  });

  return (
    <Card>
      <h2 className="text-lg font-semibold text-foreground">Profile</h2>
      <p className="mt-1 text-sm text-muted">
        Your preferred currency is used to show itinerary budgets.
      </p>

      {errors.root?.message && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errors.root.message}</span>
        </div>
      )}
      {saved && !isDirty && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-lg border border-success/20 bg-success/10 px-3 py-2 text-sm text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Your profile has been saved.</span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
        <FormField label="Email" htmlFor="profile-email" hint="Your email cannot be changed.">
          <Input id="profile-email" value={profile.email} disabled readOnly />
        </FormField>

        <FormField
          label="Full name"
          htmlFor="profile-name"
          error={errors.fullName?.message}
          required
        >
          <Input
            id="profile-name"
            autoComplete="name"
            hasError={!!errors.fullName}
            {...form.register('fullName')}
          />
        </FormField>

        <FormField
          label="Phone"
          htmlFor="profile-phone"
          error={errors.phone?.message}
          hint="Optional. Leave empty to remove it."
        >
          <Input
            id="profile-phone"
            type="tel"
            autoComplete="tel"
            placeholder="+20 100 123 4567"
            hasError={!!errors.phone}
            {...form.register('phone')}
          />
        </FormField>

        <FormField
          label="Preferred currency"
          htmlFor="profile-currency"
          error={errors.preferredCurrency?.message}
          required
        >
          <Select
            id="profile-currency"
            hasError={!!errors.preferredCurrency}
            {...form.register('preferredCurrency')}
          >
            {currencyOptions.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </FormField>

        <div className="flex justify-end">
          <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}
