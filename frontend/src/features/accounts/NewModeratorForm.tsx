// Owner: M2 (Req: ACC-13)
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import clsx from 'clsx';
import { AlertCircle, Check, CheckCircle2, Copy, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { setFieldErrors } from '@/lib/forms';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { generateTemporaryPassword, PASSWORD_REGEX } from './admin-accounts';
import {
  MODERATOR_ROLE_FOR,
  type ModeratorPrefill,
  type ProviderKind,
} from './admin-providers';
import { ProviderPicker, type PickedProvider } from './ProviderPicker';

const PASSWORD_RULE =
  'At least 8 characters with at least one letter and one digit';

// Same rules as the backend CreateModeratorDto; the backend stays the authority.
const moderatorSchema = z.object({
  fullName: z.string().trim().min(1, 'Name is required').max(100, 'Name must be 100 characters or fewer'),
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address').max(254),
  type: z.enum(['hotel', 'airline']),
  providerId: z.string().min(1, 'Choose the hotel or airline this moderator manages'),
  temporaryPassword: z
    .string()
    .max(72, 'Password must be 72 characters or fewer')
    .regex(PASSWORD_REGEX, PASSWORD_RULE),
});

type ModeratorValues = z.infer<typeof moderatorSchema>;

interface Created {
  fullName: string;
  email: string;
  providerName: string;
  type: ProviderKind;
  temporaryPassword: string;
}

export function NewModeratorForm({ prefill }: { prefill: ModeratorPrefill }) {
  const [provider, setProvider] = useState<PickedProvider | null>(
    prefill.providerId && prefill.providerName
      ? { id: prefill.providerId, name: prefill.providerName }
      : null,
  );
  const [showPassword, setShowPassword] = useState(true);
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);

  const form = useForm<ModeratorValues>({
    resolver: zodResolver(moderatorSchema),
    defaultValues: {
      fullName: '',
      email: '',
      type: prefill.type,
      providerId: provider?.id ?? '',
      temporaryPassword: generateTemporaryPassword(),
    },
  });
  const { errors, isSubmitting } = form.formState;
  const type = useWatch({ control: form.control, name: 'type' });

  const pickProvider = (p: PickedProvider | null) => {
    setProvider(p);
    form.setValue('providerId', p?.id ?? '', { shouldValidate: !!p });
  };

  const changeType = (next: ProviderKind) => {
    if (next === type) return;
    form.setValue('type', next);
    pickProvider(null); // a hotel cannot be the airline of an airline moderator
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await apiFetch('/api/admin/moderators', {
        method: 'POST',
        json: {
          fullName: values.fullName,
          email: values.email,
          role: MODERATOR_ROLE_FOR[values.type],
          providerId: values.providerId,
          temporaryPassword: values.temporaryPassword,
        },
      });
      setCopied(false);
      setCreated({
        fullName: values.fullName.trim(),
        email: values.email.trim().toLowerCase(),
        providerName: provider?.name ?? '',
        type: values.type,
        temporaryPassword: values.temporaryPassword,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        form.setError('email', { type: 'server', message: err.message });
      } else if (err instanceof ApiError && err.status === 404) {
        pickProvider(null);
        form.setError('providerId', { type: 'server', message: err.message });
      } else if (err instanceof ApiError && err.status === 400) {
        setFieldErrors(form, err);
      } else {
        form.setError('root', {
          type: 'server',
          message: 'The moderator could not be created. Please try again.',
        });
      }
    }
  });

  const startAnother = () => {
    setCreated(null);
    pickProvider(null);
    form.reset({
      fullName: '',
      email: '',
      type,
      providerId: '',
      temporaryPassword: generateTemporaryPassword(),
    });
  };

  if (created) {
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(created.temporaryPassword);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    };
    return (
      <Card className="max-w-2xl">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-success" />
          <div className="min-w-0 flex-1 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Moderator created</h2>
              <p className="mt-1 text-sm text-muted">
                <span className="font-medium text-foreground">{created.fullName}</span> (
                {created.email}) now manages{' '}
                <span className="font-medium text-foreground">{created.providerName}</span> as{' '}
                {created.type === 'hotel' ? 'a hotel' : 'an airline'} moderator.
              </p>
            </div>
            <div>
              <p className="mb-1 text-sm font-medium text-foreground">Temporary password</p>
              <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2">
                <code className="flex-1 font-mono text-base text-foreground">
                  {created.temporaryPassword}
                </code>
                <Button size="sm" variant="secondary" onClick={copy}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <p className="mt-1 text-xs text-muted">
                Share it privately. The moderator must choose a new password the
                first time they sign in. It is not shown again.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button onClick={startAnother}>Create another moderator</Button>
              <Link
                href={`/admin/accounts?search=${encodeURIComponent(created.email)}`}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-medium text-secondary-foreground hover:bg-surface-muted"
              >
                View in accounts
              </Link>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  const noun = type === 'hotel' ? 'Hotel' : 'Airline';

  return (
    <Card className="max-w-2xl">
      {errors.root?.message && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errors.root.message}</span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-foreground">
            Moderator type <span className="text-danger">*</span>
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(['hotel', 'airline'] as const).map((kind) => (
              <label
                key={kind}
                className={clsx(
                  'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm',
                  type === kind
                    ? 'border-primary bg-primary/5 text-foreground'
                    : 'border-border text-secondary-foreground hover:bg-surface-muted',
                )}
              >
                <input
                  type="radio"
                  name="moderator-type"
                  value={kind}
                  checked={type === kind}
                  onChange={() => changeType(kind)}
                  className="h-4 w-4 accent-[var(--color-primary)]"
                />
                {kind === 'hotel' ? 'Hotel moderator' : 'Airline moderator'}
              </label>
            ))}
          </div>
        </fieldset>

        <FormField
          label={noun}
          htmlFor="moderator-provider"
          error={errors.providerId?.message}
          hint={`Only active ${type}s are listed. A moderator manages exactly one ${type}.`}
          required
        >
          <ProviderPicker
            inputId="moderator-provider"
            type={type}
            value={provider}
            onChange={pickProvider}
            hasError={!!errors.providerId}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" htmlFor="moderator-name" error={errors.fullName?.message} required>
            <Input
              id="moderator-name"
              autoComplete="off"
              hasError={!!errors.fullName}
              {...form.register('fullName')}
            />
          </FormField>
          <FormField label="Email" htmlFor="moderator-email" error={errors.email?.message} required>
            <Input
              id="moderator-email"
              type="email"
              autoComplete="off"
              hasError={!!errors.email}
              {...form.register('email')}
            />
          </FormField>
        </div>

        <FormField
          label="Temporary password"
          htmlFor="moderator-password"
          error={errors.temporaryPassword?.message}
          hint={errors.temporaryPassword ? undefined : `${PASSWORD_RULE}. They must change it at first sign-in.`}
          required
        >
          <div className="flex gap-2">
            <Input
              id="moderator-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              className="font-mono"
              hasError={!!errors.temporaryPassword}
              {...form.register('temporaryPassword')}
            />
            <Button
              variant="secondary"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
            <Button
              variant="secondary"
              aria-label="Generate a new password"
              onClick={() =>
                form.setValue('temporaryPassword', generateTemporaryPassword(), {
                  shouldValidate: true,
                })
              }
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </FormField>

        <div className="flex justify-end">
          <Button type="submit" loading={isSubmitting}>
            Create moderator
          </Button>
        </div>
      </form>
    </Card>
  );
}
