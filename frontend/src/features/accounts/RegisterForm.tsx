// Owner: M2 (Req: ACC-01, ACC-10, ACC-18)
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import { useSession } from '@/lib/use-session';
import type { SessionUser } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { postLoginDestination, withNext } from './redirect';

// Same rules as the backend RegisterDto (ACC-01); the backend stays the authority.
const PASSWORD_RULE =
  'At least 8 characters with at least one letter and one digit';

const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, 'Name is required')
      .max(100, 'Name must be 100 characters or fewer'),
    email: z
      .string()
      .trim()
      .min(1, 'Email is required')
      .email('Enter a valid email address'),
    password: z
      .string()
      .max(72, 'Password must be 72 characters or fewer')
      .regex(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, PASSWORD_RULE),
    confirmPassword: z.string().min(1, 'Please repeat your password'),
    acceptTerms: z.boolean().refine((v) => v === true, {
      message: 'You must accept the terms and privacy policy',
    }),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type RegisterValues = z.infer<typeof registerSchema>;

interface LoginResponse {
  user: SessionUser;
  homePath: string;
}

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const { refresh } = useSession();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitting(true);
    try {
      // ACC-18: only travellers register; the role is always set by the backend
      await apiFetch('/api/auth/register', {
        method: 'POST',
        json: {
          fullName: values.fullName,
          email: values.email,
          password: values.password,
          acceptTerms: values.acceptTerms,
        },
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        form.setError('email', { type: 'server', message: err.message });
      } else if (err instanceof ApiError && err.status === 400) {
        setFieldErrors(form, err);
      } else {
        form.setError('root', {
          type: 'server',
          message: 'We could not create your account right now. Please try again.',
        });
      }
      setSubmitting(false);
      return;
    }

    // Account created: sign in straight away and continue to the restricted action (ACC-10)
    try {
      const res = await apiFetch<LoginResponse>('/api/auth/login', {
        method: 'POST',
        json: { email: values.email, password: values.password },
      });
      await refresh();
      router.replace(postLoginDestination({ next, homePath: res.homePath }));
      router.refresh();
    } catch {
      const params = new URLSearchParams({ registered: '1' });
      const loginUrl = withNext('/login', next);
      router.replace(
        `${loginUrl}${loginUrl.includes('?') ? '&' : '?'}${params.toString()}`,
      );
    }
  });

  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        Create your account
      </h1>
      <p className="mt-1 text-sm text-muted">
        Book flights and hotels, plan itineraries and share your travel stories.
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

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
        <FormField
          label="Full name"
          htmlFor="register-name"
          error={errors.fullName?.message}
          required
        >
          <Input
            id="register-name"
            autoComplete="name"
            hasError={!!errors.fullName}
            {...form.register('fullName')}
          />
        </FormField>

        <FormField
          label="Email"
          htmlFor="register-email"
          error={errors.email?.message}
          required
        >
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
            hasError={!!errors.email}
            {...form.register('email')}
          />
        </FormField>

        <FormField
          label="Password"
          htmlFor="register-password"
          error={errors.password?.message}
          hint={PASSWORD_RULE}
          required
        >
          <Input
            id="register-password"
            type="password"
            autoComplete="new-password"
            hasError={!!errors.password}
            {...form.register('password')}
          />
        </FormField>

        <FormField
          label="Confirm password"
          htmlFor="register-confirm"
          error={errors.confirmPassword?.message}
          required
        >
          <Input
            id="register-confirm"
            type="password"
            autoComplete="new-password"
            hasError={!!errors.confirmPassword}
            {...form.register('confirmPassword')}
          />
        </FormField>

        <div className="space-y-1.5">
          <Checkbox
            id="register-terms"
            label={
              <>
                I agree to the Terms of Service and Privacy Policy, including how
                Safarny stores my account and booking data.
              </>
            }
            {...form.register('acceptTerms')}
          />
          {errors.acceptTerms?.message && (
            <p role="alert" className="text-xs font-medium text-danger">
              {errors.acceptTerms.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" loading={submitting}>
          Create account
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link
          href={withNext('/login', next)}
          className="font-medium text-primary hover:underline"
        >
          Sign in
        </Link>
      </p>
    </Card>
  );
}
