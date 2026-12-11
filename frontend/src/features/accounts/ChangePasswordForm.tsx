// Owner: M2 (Req: ACC-08, ACC-07a, ACC-13)
'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { homePathForRole } from '@/lib/auth-redirect';
import { setFieldErrors } from '@/lib/forms';
import { useSession } from '@/lib/use-session';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { safeNext } from './redirect';

const PASSWORD_RULE =
  'At least 8 characters with at least one letter and one digit';

// Same rules as the backend ChangePasswordDto; the backend stays the authority.
const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .max(72, 'Password must be 72 characters or fewer')
      .regex(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, PASSWORD_RULE),
    confirmPassword: z.string().min(1, 'Please repeat the new password'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'New password must be different from the current password',
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export function ChangePasswordForm({ role }: { role: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const forced = searchParams.get('forced') === '1';
  const next = searchParams.get('next');
  const { refresh } = useSession();
  const [done, setDone] = useState(false);

  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setDone(false);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'PATCH',
        json: {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        },
      });
      await refresh(); // mustChangePassword is now false
      if (forced) {
        // continue to where the user was going (ACC-10), else the role's home (ACC-04)
        router.replace(safeNext(next) ?? homePathForRole(role));
        router.refresh();
        return;
      }
      form.reset();
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setFieldErrors(form, err);
      } else {
        form.setError('root', {
          type: 'server',
          message: 'Your password could not be changed. Please try again.',
        });
      }
    }
  });

  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        {forced ? 'Choose a new password' : 'Change password'}
      </h1>

      {forced ? (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-sm text-foreground">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <span>
            Your account is using a temporary password set by an administrator.
            Choose your own password to continue.
          </span>
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted">
          Enter your current password, then choose a new one.
        </p>
      )}

      {errors.root?.message && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errors.root.message}</span>
        </div>
      )}
      {done && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-lg border border-success/20 bg-success/10 px-3 py-2 text-sm text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Your password has been changed.</span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
        <FormField
          label={forced ? 'Temporary password' : 'Current password'}
          htmlFor="cp-current"
          error={errors.currentPassword?.message}
          required
        >
          <Input
            id="cp-current"
            type="password"
            autoComplete="current-password"
            hasError={!!errors.currentPassword}
            {...form.register('currentPassword')}
          />
        </FormField>

        <FormField
          label="New password"
          htmlFor="cp-new"
          error={errors.newPassword?.message}
          hint={PASSWORD_RULE}
          required
        >
          <Input
            id="cp-new"
            type="password"
            autoComplete="new-password"
            hasError={!!errors.newPassword}
            {...form.register('newPassword')}
          />
        </FormField>

        <FormField
          label="Confirm new password"
          htmlFor="cp-confirm"
          error={errors.confirmPassword?.message}
          required
        >
          <Input
            id="cp-confirm"
            type="password"
            autoComplete="new-password"
            hasError={!!errors.confirmPassword}
            {...form.register('confirmPassword')}
          />
        </FormField>

        <Button type="submit" className="w-full" loading={isSubmitting}>
          {forced ? 'Save and continue' : 'Change password'}
        </Button>
      </form>
    </Card>
  );
}
