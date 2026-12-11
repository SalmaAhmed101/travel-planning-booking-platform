// Owner: M5 (Req: GEN-02)
import { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { ApiError } from './api';

export function setFieldErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  err: unknown,
): void {
  if (!(err instanceof ApiError)) {
    return;
  }

  if (Array.isArray(err.details) && err.details.length > 0) {
    for (const detail of err.details) {
      if (!detail?.property) continue;
      const messages = detail.constraints
        ? Object.values(detail.constraints).filter(Boolean)
        : [];
      const message = messages[0] || err.message || 'Invalid value';
      form.setError(detail.property as FieldPath<T>, {
        type: 'server',
        message,
      });
    }
    return;
  }

  form.setError('root', {
    type: 'server',
    message: err.message || 'Please check your input and try again.',
  });
}