'use client';
import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { setFieldErrors } from '@/lib/forms';
import type { ApiError } from '@/lib/api';
import { errMessage, statusOf } from './errors';
import { useToast } from './ui';

/** Runs an async action: toast on success/failure, /forbidden on 403. Returns undefined on failure. */
export function useAction() {
  const toast = useToast();
  const router = useRouter();
  return useCallback(
    async function run<T>(fn: () => Promise<T>, okMessage?: string): Promise<T | undefined> {
      try {
        const r = await fn();
        if (okMessage) toast.success(okMessage);
        return r;
      } catch (e) {
        if (statusOf(e) === 403) router.push('/forbidden');
        else toast.error(errMessage(e));
        return undefined;
      }
    },
    [toast, router],
  );
}

/**
 * For react-hook-form forms (GEN-02): backend field errors go under the right field,
 * anything else becomes a toast. `fn` should throw on failure.
 */
export function useFormSubmit<T extends FieldValues>(form: UseFormReturn<T>) {
  const toast = useToast();
  const router = useRouter();
  return (fn: (values: T) => Promise<void>) =>
    form.handleSubmit(async (values) => {
      try {
        await fn(values);
      } catch (e) {
        const err = e as ApiError;
        if (statusOf(e) === 403) return router.push('/forbidden');
        if (err?.details?.length) setFieldErrors(form as unknown as UseFormReturn<FieldValues>, err);
        toast.error(errMessage(e));
      }
    });
}
