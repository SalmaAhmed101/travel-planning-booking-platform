'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { Badge } from '@/components/ui/Badge';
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
import {
  airlineCreateRequest,
  airlineCreateSchema,
  createdAirlineSchema,
  logoSelectionError,
  type AirlineCreateFields,
  type CreatedAirline,
} from './airline-create-form';

type SelectedLogo = { file: File; url: string };

function LogoImage({ url, label }: { url: string; label: string }) {
  return (
    <Image
      src={url}
      alt={label}
      width={84}
      height={84}
      unoptimized
      className="h-[84px] w-[84px] rounded-lg border bg-surface-muted p-2 object-contain"
    />
  );
}

function AirlineCreated({
  airline,
  onCreateAnother,
}: {
  airline: CreatedAirline;
  onCreateAnother: () => void;
}) {
  return (
    <Card className="space-y-5 border-success/30">
      <p role="status" className="flex items-center gap-2 font-semibold text-success">
        <CheckCircle2 size={18} aria-hidden="true" /> Airline created.
      </p>
      <div className="flex flex-wrap items-start gap-4">
        {airline.logoUrl && <LogoImage url={airline.logoUrl} label={`${airline.name} logo`} />}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold wrap-anywhere">{airline.name}</h2>
            <Badge variant={airline.isActive ? 'success' : 'neutral'}>
              {airline.isActive ? 'Active' : 'Inactive'}
            </Badge>
          </div>
          <dl className="space-y-1 text-sm">
            <div>
              <dt className="inline font-medium">Airline code </dt>
              <dd className="inline wrap-anywhere text-muted">{airline.code}</dd>
            </div>
            <div>
              <dt className="inline font-medium">Airline ID </dt>
              <dd className="inline wrap-anywhere text-muted">{airline.id}</dd>
            </div>
          </dl>
        </div>
      </div>
      <Button variant="secondary" onClick={onCreateAnother}>
        Create another airline
      </Button>
    </Card>
  );
}

export function CreateAirlineForm() {
  const [logo, setLogo] = useState<SelectedLogo>();
  const [logoError, setLogoError] = useState<string>();
  const [created, setCreated] = useState<CreatedAirline>();
  const submissionInProgress = useRef(false);
  const router = useRouter();
  const toast = useToast();
  const form = useForm<AirlineCreateFields>({
    resolver: zodResolver(airlineCreateSchema),
    defaultValues: { name: '', code: '' },
  });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (logo) return () => URL.revokeObjectURL(logo.url);
  }, [logo]);

  function validatePicker(event: FormEvent<HTMLDivElement>) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'file') return;
    // ImageUploader drops invalid selections before calling onUpload.
    const error = logoSelectionError(Array.from(input.files ?? []));
    if (error) {
      event.stopPropagation();
      input.value = '';
      setLogoError(error);
    }
  }

  async function pickLogo(files: File[]) {
    const error = logoSelectionError(files);
    setLogoError(error);
    if (!error && files[0]) setLogo({ file: files[0], url: URL.createObjectURL(files[0]) });
  }

  async function create(fields: AirlineCreateFields) {
    if (logoError) return;
    form.clearErrors('root');
    try {
      const response = await apiFetch<unknown>('/api/airlines', {
        method: 'POST',
        ...airlineCreateRequest(fields, logo?.file),
      });
      const airline = createdAirlineSchema.parse(response);
      setCreated(airline);
      setLogo(undefined);
      toast.success('Airline created.');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace(loginHref(ROUTES.adminAirlinesNew));
        return;
      }
      if (error instanceof ApiError && error.status === 403) {
        router.replace(ROUTES.forbidden);
        return;
      }
      const message =
        error instanceof ApiError && error.status < 500
          ? error.message
          : 'Airline creation could not be confirmed. Try again.';
      toast.error(message);
      if (error instanceof ApiError) {
        const fieldErrors = error.details?.filter(
          ({ property }) => property === 'name' || property === 'code',
        );
        if (fieldErrors?.length) {
          setFieldErrors(form, new ApiError(error.status, error.message, error.code, fieldErrors));
          return;
        }
        if (
          error.status === 413 ||
          (logo && error.status === 400 && /\b(file|image|logo)\b/i.test(message))
        ) {
          setLogoError(message);
          return;
        }
      }
      form.setError('root', { type: 'server', message });
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionInProgress.current || logoError) return;
    submissionInProgress.current = true;
    try {
      await form.handleSubmit(create)(event);
    } finally {
      submissionInProgress.current = false;
    }
  }

  if (created)
    return (
      <AirlineCreated
        airline={created}
        onCreateAnother={() => {
          form.reset();
          setCreated(undefined);
        }}
      />
    );

  return (
    <form
      aria-label="Create airline"
      className="min-w-0 space-y-5"
      noValidate
      onSubmit={(event) => void submit(event)}
    >
      <fieldset
        aria-busy={isSubmitting}
        disabled={isSubmitting}
        className="grid min-w-0 items-start gap-4 md:grid-cols-2"
      >
        <legend className="sr-only">New airline profile</legend>
        <Card className="min-w-0 space-y-4">
          <h2 className="text-lg font-semibold">Airline details</h2>
          <FormField
            label="Airline name"
            htmlFor="airline-name"
            required
            error={errors.name?.message}
          >
            <Input
              {...form.register('name')}
              id="airline-name"
              autoComplete="organization"
              aria-required="true"
              aria-invalid={Boolean(errors.name)}
              hasError={Boolean(errors.name)}
            />
          </FormField>
          <FormField
            label="Airline code"
            htmlFor="airline-code"
            required
            error={errors.code?.message}
          >
            <Input
              {...form.register('code')}
              id="airline-code"
              autoComplete="off"
              aria-required="true"
              aria-invalid={Boolean(errors.code)}
              hasError={Boolean(errors.code)}
            />
          </FormField>
        </Card>
        <Card className="min-w-0 space-y-3">
          <h2 className="text-lg font-semibold">
            <label htmlFor="airline-logo">Airline logo</label>
          </h2>
          <p id="airline-logo-rules" className="text-sm text-muted">
            Optional. One JPG or PNG image, up to 5 MB.
          </p>
          <div
            className="min-w-0 space-y-2 rounded-lg border border-dashed bg-surface-muted p-3 [&_span]:min-w-0 [&_span]:wrap-anywhere [&_input]:block [&_input]:max-w-full [&_input]:rounded [&_input:disabled]:hidden [&_input:focus-visible]:outline-2 [&_input:focus-visible]:outline-primary [&_input::file-selector-button]:mr-2 [&_input::file-selector-button]:rounded [&_input::file-selector-button]:border-0 [&_input::file-selector-button]:bg-secondary [&_input::file-selector-button]:px-2.5 [&_input::file-selector-button]:py-1.5 [&_input::file-selector-button]:text-primary"
            onChangeCapture={validatePicker}
            ref={(wrapper) => {
              const picker = wrapper?.querySelector('input[type="file"]');
              if (!picker) return;
              picker.id = 'airline-logo';
              picker.setAttribute('aria-invalid', String(Boolean(logoError)));
              picker.setAttribute(
                'aria-describedby',
                logoError ? 'airline-logo-rules airline-logo-error' : 'airline-logo-rules',
              );
            }}
          >
            <ImageUploader
              key={logo ? 'selected' : 'picker'}
              max={1}
              value={logo ? [{ id: 'logo', filename: logo.file.name, url: logo.url }] : []}
              onUpload={pickLogo}
              onRemove={async () => {
                setLogo(undefined);
                setLogoError(undefined);
              }}
            />
          </div>
          {logo && <LogoImage url={logo.url} label="Selected logo preview" />}
          {logoError && (
            <p id="airline-logo-error" role="alert" className="text-sm text-danger">
              {logoError}
            </p>
          )}
          {logoError && !logo && (
            <Button variant="ghost" size="sm" onClick={() => setLogoError(undefined)}>
              Continue without logo
            </Button>
          )}
        </Card>
      </fieldset>
      {errors.root?.message && (
        <p role="alert" className="rounded-lg border border-danger/25 p-3 text-sm text-danger">
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Link
          href={ROUTES.adminAnalytics}
          className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-medium text-primary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary"
        >
          Cancel
        </Link>
        <Button type="submit" loading={isSubmitting} disabled={Boolean(logoError)}>
          {isSubmitting ? 'Creating airline…' : 'Create airline'}{' '}
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}
