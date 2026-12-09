// Owner: M2 (Req: ACC-04, ACC-05, ACC-06, ACC-10)
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, Info } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import { useSession } from '@/lib/use-session';
import type { SessionUser } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/feedback';
import { postLoginDestination, withNext } from './redirect';
import {
  forgetSession,
  silentRefresh,
  useSessionHint,
} from './session-refresh';

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginValues = z.infer<typeof loginSchema>;

interface LoginResponse {
  user: SessionUser;
  homePath: string;
}

// The backend already words these for the user (ACC-04, ACC-05): show them as they are.
const SHOWN_AS_IS = new Set([
  'INVALID_CREDENTIALS',
  'ACCOUNT_LOCKED',
  'ACCOUNT_SUSPENDED',
  'ACCOUNT_DEACTIVATED',
]);

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const justRegistered = searchParams.get('registered') === '1';
  const deactivated = searchParams.get('deactivated') === '1';
  const { refresh } = useSession();
  const [submitting, setSubmitting] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // ACC-06: a browser that had a session (expired access cookie) is signed back
  // in silently and sent on to ?next=; guests skip this and see the form.
  const hasSessionHint = useSessionHint();
  useEffect(() => {
    if (!hasSessionHint) return;
    let cancelled = false;
    void (async () => {
      const result = await silentRefresh();
      if (result.ok && !cancelled) {
        try {
          const me = await apiFetch<LoginResponse>('/api/auth/me');
          await refresh();
          router.replace(
            postLoginDestination({
              next,
              homePath: me.homePath,
              mustChangePassword: me.user.mustChangePassword,
            }),
          );
          router.refresh();
          return;
        } catch {
          forgetSession(); // could not load the user: show the form
        }
      }
      // e.g. "Your session expired after 30 minutes of inactivity..."
      // (not skipped when cancelled: a failed refresh itself clears the hint
      // and re-runs this effect, and the message must still be shown)
      setSessionNotice(result.ok ? null : (result.message ?? null));
    })();
    return () => {
      cancelled = true;
    };
  }, [hasSessionHint, next, refresh, router]);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitting(true);
    try {
      const res = await apiFetch<LoginResponse>('/api/auth/login', {
        method: 'POST',
        json: { email: values.email, password: values.password },
      });
      await refresh(); // header and user menu switch to the signed-in user
      router.replace(
        postLoginDestination({
          next,
          homePath: res.homePath,
          mustChangePassword: res.user.mustChangePassword,
        }),
      );
      router.refresh(); // server components re-render with the new cookies
    } catch (err) {
      if (err instanceof ApiError && err.code && SHOWN_AS_IS.has(err.code)) {
        form.setError('root', { type: 'server', message: err.message });
      } else if (err instanceof ApiError && err.status === 400) {
        setFieldErrors(form, err);
      } else {
        form.setError('root', {
          type: 'server',
          message: 'We could not sign you in right now. Please try again.',
        });
      }
      form.resetField('password');
      setSubmitting(false);
    }
  });

  // while restoring a session (the hint disappears if it fails)
  if (hasSessionHint) {
    return (
      <Card className="mx-auto w-full max-w-md" aria-busy="true">
        <p className="mb-4 text-sm text-muted">Checking your session…</p>
        <Skeleton lines={5} />
      </Card>
    );
  }

  const infoNotice =
    sessionNotice ??
    (next && !justRegistered && !deactivated
      ? 'Please sign in to continue.'
      : null);

  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        Sign in
      </h1>
      <p className="mt-1 text-sm text-muted">
        Welcome back. Sign in to book trips, manage reservations and plan
        itineraries.
      </p>

      {infoNotice && (
        <p
          role="status"
          className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-foreground"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <span>{infoNotice}</span>
        </p>
      )}

      {justRegistered && (
        <p className="mt-4 rounded-lg border border-success/20 bg-success/10 px-3 py-2 text-sm text-success">
          Your account was created. Please sign in.
        </p>
      )}

      {deactivated && (
        <p className="mt-4 rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-foreground">
          Your account has been deactivated and you have been signed out.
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

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
        <FormField
          label="Email"
          htmlFor="login-email"
          error={errors.email?.message}
          required
        >
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            hasError={!!errors.email}
            {...form.register('email')}
          />
        </FormField>

        <FormField
          label="Password"
          htmlFor="login-password"
          error={errors.password?.message}
          required
        >
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            hasError={!!errors.password}
            {...form.register('password')}
          />
        </FormField>

        <Button type="submit" className="w-full" loading={submitting}>
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        New to Safarny?{' '}
        <Link
          href={withNext('/register', next)}
          className="font-medium text-primary hover:underline"
        >
          Create an account
        </Link>
      </p>
    </Card>
  );
}
