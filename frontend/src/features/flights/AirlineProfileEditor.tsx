'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import clsx from 'clsx';
import { CheckCircle2, ImageIcon, X } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { ImageUploader } from '@/features/community/ImageUploader';
import { ApiError, apiFetch } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { setFieldErrors } from '@/lib/forms';
import { ROUTES } from '@/lib/nav';
import type { AirlineProfile } from './airline-dashboard-data';
import {
  airlineLogoSelectionError,
  airlineProfilePatch,
  airlineProfileSchema,
  type AirlineProfileFields,
} from './airline-profile-form';

interface PendingLogo {
  file: File;
  url: string;
}

const HTTP_URL_RE = /^https?:\/\/.+/i;

function LogoPreview({ label, src }: { label: string; src: string | null }) {
  return (
    <figure className="space-y-2">
      <div className="flex h-24 w-24 items-center justify-center rounded-xl border bg-surface-muted p-2.5">
        {src ? (
          <Image
            src={src}
            alt={label}
            width={76}
            height={76}
            unoptimized
            className="h-full w-full object-contain"
          />
        ) : (
          <ImageIcon size={24} aria-hidden="true" className="text-muted" />
        )}
      </div>
      <figcaption className="text-xs font-medium text-muted">
        {src ? label : 'No logo uploaded'}
      </figcaption>
    </figure>
  );
}

function profileFields({ name, code }: AirlineProfile): AirlineProfileFields {
  return { name, code };
}

export function AirlineProfileEditor({ airline }: { airline: AirlineProfile }) {
  const [saved, setSaved] = useState(airline);
  const [pendingLogo, setPendingLogo] = useState<PendingLogo | null>(null);
  const [logoUrlInput, setLogoUrlInput] = useState('');
  const [logoError, setLogoError] = useState<string>();
  const [logoUrlError, setLogoUrlError] = useState<string>();
  const [confirmation, setConfirmation] = useState('');
  const submissionInProgress = useRef(false);
  const router = useRouter();
  const toast = useToast();
  const form = useForm<AirlineProfileFields>({
    resolver: zodResolver(airlineProfileSchema),
    defaultValues: profileFields(airline),
  });
  const { errors, isSubmitting } = form.formState;
  const [name, code] = useWatch({ control: form.control, name: ['name', 'code'] });
  const trimmedLogoUrl = logoUrlInput.trim();
  const hasValidPreviewUrl = !pendingLogo && HTTP_URL_RE.test(trimmedLogoUrl);
  const hasChanges =
    Boolean(pendingLogo) ||
    Boolean(trimmedLogoUrl) ||
    name.trim() !== saved.name ||
    code.trim() !== saved.code;
  const previewUrl = pendingLogo?.url;

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function validatePickerChange(event: FormEvent<HTMLFieldSetElement>) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'file') return;
    // The shared uploader filters invalid files before calling onUpload.
    const error = airlineLogoSelectionError(Array.from(input.files ?? []));
    if (!error) return;
    event.stopPropagation();
    input.value = '';
    setLogoError(error);
    setConfirmation('');
  }

  async function selectLogo(files: File[]) {
    const error = airlineLogoSelectionError(files);
    setLogoError(error);
    setConfirmation('');
    if (error || !files[0]) return;
    setLogoUrlInput('');
    setLogoUrlError(undefined);
    setPendingLogo({ file: files[0], url: URL.createObjectURL(files[0]) });
  }

  async function save(values: AirlineProfileFields) {
    setLogoUrlError(undefined);
    if (!pendingLogo && trimmedLogoUrl && !HTTP_URL_RE.test(trimmedLogoUrl)) {
      setLogoUrlError('Logo URL must start with http:// or https://');
      return;
    }

    let requestInit: { body?: FormData; json?: Record<string, string> } | null = null;

    if (pendingLogo) {
      requestInit = airlineProfilePatch(saved, values, pendingLogo.file);
    } else if (trimmedLogoUrl) {
      const json: Record<string, string> = { logoUrl: trimmedLogoUrl };
      if (values.name.trim() !== saved.name) json.name = values.name.trim();
      if (values.code.trim() !== saved.code) json.code = values.code.trim();
      requestInit = { json };
    } else {
      requestInit = airlineProfilePatch(saved, values, undefined);
    }

    if (!requestInit) return;
    form.clearErrors('root');
    setConfirmation('');
    try {
      const updated = await apiFetch<AirlineProfile>(`/api/airlines/${saved.id}`, {
        method: 'PATCH',
        ...requestInit,
      });
      if (updated?.id !== saved.id) throw new Error('Unexpected airline profile response');
      setSaved(updated);
      form.reset(profileFields(updated));
      setPendingLogo(null);
      setLogoUrlInput('');
      setLogoError(undefined);
      setLogoUrlError(undefined);
      const message = 'Airline profile saved.';
      toast.success(message);
      setConfirmation(message);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace(loginHref(ROUTES.moderatorAirlineProfile));
        return;
      }
      if (error instanceof ApiError && error.status === 403) {
        router.replace(ROUTES.forbidden);
        return;
      }
      const message =
        error instanceof ApiError && error.status < 500
          ? error.message
          : 'The profile could not be saved. Try again.';
      toast.error(message);
      if (
        error instanceof ApiError &&
        error.details?.some(({ property }) => property === 'name' || property === 'code')
      ) {
        setFieldErrors(form, error);
      } else {
        form.setError('root', { type: 'server', message });
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionInProgress.current) return;
    submissionInProgress.current = true;
    try {
      await form.handleSubmit(save)(event);
    } finally {
      submissionInProgress.current = false;
    }
  }

  return (
    <form
      aria-label="Edit airline profile"
      className="space-y-5"
      noValidate
      onChange={() => setConfirmation('')}
      onSubmit={(event) => void submit(event)}
    >
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <legend className="sr-only">Airline profile fields</legend>
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
          <Card className="min-w-0 space-y-4">
            <h2 className="text-lg font-semibold">Airline details</h2>
            <FormField
              label="Airline name"
              htmlFor="airline-profile-name"
              error={errors.name?.message}
              required
            >
              <Input
                {...form.register('name')}
                id="airline-profile-name"
                autoComplete="organization"
                aria-required="true"
                aria-invalid={Boolean(errors.name)}
                hasError={Boolean(errors.name)}
              />
            </FormField>
            <FormField
              label="Airline code"
              htmlFor="airline-profile-code"
              error={errors.code?.message}
              required
            >
              <Input
                {...form.register('code')}
                id="airline-profile-code"
                autoComplete="off"
                aria-required="true"
                aria-invalid={Boolean(errors.code)}
                hasError={Boolean(errors.code)}
              />
            </FormField>
          </Card>
          <Card className="min-w-0 space-y-4">
            <h2 className="text-lg font-semibold">Airline logo</h2>
            <div className="flex flex-wrap gap-4">
              <LogoPreview label="Current logo" src={saved.logoUrl} />
              {pendingLogo && <LogoPreview label="Replacement preview" src={pendingLogo.url} />}
              {hasValidPreviewUrl && (
                <LogoPreview label="URL preview" src={trimmedLogoUrl} />
              )}
            </div>
            <fieldset
              aria-describedby={
                logoError ? 'airline-logo-rules airline-logo-error' : 'airline-logo-rules'
              }
              className="min-w-0 space-y-2"
              onChangeCapture={validatePickerChange}
            >
              <legend className="text-sm font-medium">
                <label htmlFor="airline-logo-file">Upload from device</label>
              </legend>
              <p id="airline-logo-rules" className="text-sm text-muted">
                One JPG or PNG image, up to 5 MB.
              </p>
              <div
                className={clsx(
                  'rounded-lg border border-dashed bg-surface-muted p-3',
                  '[&_button]:shrink-0 [&_span]:min-w-0 [&_span]:wrap-anywhere',
                  '[&_input]:max-w-full [&_input]:rounded [&_input]:focus-visible:outline-2 [&_input]:focus-visible:outline-primary',
                  '[&_input::file-selector-button]:mr-2 [&_input::file-selector-button]:rounded [&_input::file-selector-button]:border-0 [&_input::file-selector-button]:bg-secondary [&_input::file-selector-button]:px-3 [&_input::file-selector-button]:py-1.5 [&_input::file-selector-button]:text-primary',
                  pendingLogo && '[&_input]:hidden',
                )}
                ref={(wrapper) => {
                  const input = wrapper?.querySelector('input[type="file"]');
                  if (!input) return;
                  // The frozen uploader props do not expose an input id.
                  input.id = 'airline-logo-file';
                  input.setAttribute('aria-invalid', String(Boolean(logoError)));
                }}
              >
                <ImageUploader
                  key={pendingLogo ? 'replacement' : 'picker'}
                  max={1}
                  value={
                    pendingLogo
                      ? [
                          {
                            id: 'replacement',
                            url: pendingLogo.url,
                            filename: pendingLogo.file.name,
                          },
                        ]
                      : []
                  }
                  onUpload={selectLogo}
                  onRemove={async () => {
                    setPendingLogo(null);
                    setLogoError(undefined);
                  }}
                />
              </div>
              {logoError && (
                <p id="airline-logo-error" role="alert" className="text-sm text-danger">
                  {logoError}
                </p>
              )}
            </fieldset>

            <div className="border-t pt-3">
              <FormField
                label="Or paste logo image URL"
                htmlFor="airline-logo-url"
                error={logoUrlError}
              >
                <Input
                  id="airline-logo-url"
                  type="url"
                  placeholder="https://i.ibb.co/example/airline-logo.png"
                  value={logoUrlInput}
                  onChange={(e) => {
                    const next = e.target.value;
                    setLogoUrlInput(next);
                    setLogoUrlError(undefined);
                    if (next.trim()) {
                      setPendingLogo(null);
                      setLogoError(undefined);
                    }
                  }}
                  hasError={Boolean(logoUrlError)}
                />
              </FormField>
            </div>
          </Card>
        </div>
      </fieldset>
      {errors.root?.message && (
        <p
          role="alert"
          className="rounded-lg border border-danger/25 bg-surface p-3 text-sm text-danger"
        >
          {errors.root.message}
        </p>
      )}
      {confirmation && (
        <div className="fixed inset-x-4 bottom-4 z-50 flex items-center gap-2 rounded-xl border border-success/25 bg-surface p-3 shadow-lg sm:inset-x-auto sm:right-6">
          <p
            role="status"
            className="flex flex-1 items-center gap-2 text-sm font-medium text-success"
          >
            <CheckCircle2 size={17} aria-hidden="true" className="shrink-0" /> {confirmation}
          </p>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Dismiss save notification"
            className="w-8 px-0"
            onClick={() => setConfirmation('')}
          >
            <X size={16} aria-hidden="true" />
          </Button>
        </div>
      )}
      <div className="flex justify-end">
        <Button
          type="submit"
          className="w-full sm:w-auto"
          loading={isSubmitting}
          disabled={!hasChanges}
        >
          {isSubmitting ? 'Saving changes…' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}