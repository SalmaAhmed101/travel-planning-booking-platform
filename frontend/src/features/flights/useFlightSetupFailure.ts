import { useRouter } from 'next/navigation';
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { setFieldErrors } from '@/lib/forms';
import { ROUTES } from '@/lib/nav';

export function useFlightSetupFailure<T extends FieldValues>(
  form: UseFormReturn<T>,
  returnPath: string = ROUTES.moderatorAirlineFlightsNew,
) {
  const router = useRouter();
  const toast = useToast();

  return (error: unknown, fallback: string, field?: FieldPath<T>) => {
    if (error instanceof ApiError && error.status === 401) {
      router.replace(loginHref(returnPath));
      return;
    }
    if (error instanceof ApiError && error.status === 403) {
      router.replace(ROUTES.forbidden);
      return;
    }

    const requestError = error instanceof ApiError && error.status < 500 ? error : undefined;
    const message = requestError?.message || fallback;
    if (requestError?.details?.length) {
      setFieldErrors(form, requestError);
    } else if (field) {
      form.setError(field, { type: 'server', message });
    } else if (requestError) {
      setFieldErrors(form, requestError);
    } else {
      form.setError('root', { type: 'server', message });
    }
    toast.error(message);
  };
}
