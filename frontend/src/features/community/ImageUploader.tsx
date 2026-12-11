// Owner: M7 (Req: GEN-08). Shared image uploader slot used by M3, M4, M6, M7.
'use client';

import React, { useId, useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import type { UploadedImage } from '@/lib/types';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png']);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.details?.length) {
      const first = Object.values(err.details[0].constraints ?? {})[0];
      if (first) return first;
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function ImageUploader({
  value,
  onUpload,
  onRemove,
  max,
}: {
  value: UploadedImage[];
  onUpload: (files: File[]) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  max: number;
}) {
  const inputId = useId();
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remaining = Math.max(0, max - value.length);
  const atLimit = remaining === 0;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const picked = Array.from(input.files ?? []);
    input.value = '';
    if (picked.length === 0) return;

    setError(null);
    const errors: string[] = [];
    const valid: File[] = [];

    for (const file of picked) {
      if (!ALLOWED_TYPES.has(file.type)) {
        errors.push(`"${file.name}" skipped: only JPG and PNG images are allowed.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        errors.push(`"${file.name}" skipped: each file must be 5 MB or smaller.`);
        continue;
      }
      valid.push(file);
    }

    if (valid.length > remaining) {
      errors.push(
        `You can have at most ${max} image${max === 1 ? '' : 's'}. Extra file(s) were skipped.`,
      );
    }

    const toUpload = valid.slice(0, remaining);
    if (errors.length > 0) {
      setError(errors.join(' '));
    }
    if (toUpload.length === 0) return;

    setUploading(true);
    try {
      await onUpload(toUpload);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not upload image(s).'));
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove(id: string) {
    setError(null);
    setRemovingId(id);
    try {
      await onRemove(id);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not remove image.'));
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border bg-surface-muted/50 p-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <ImagePlus className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <label htmlFor={inputId} className="sr-only">
            Upload JPG or PNG images
          </label>
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/png"
            multiple={max > 1}
            disabled={atLimit || uploading}
            onChange={handleFileChange}
            className="min-w-0 max-w-full text-sm text-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary-foreground hover:file:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
        <span className="shrink-0 text-xs text-muted">
          {value.length} / {max} (JPG/PNG, max 5 MB)
        </span>
      </div>

      {uploading && (
        <div
          role="status"
          className="space-y-1.5 rounded-lg border border-border bg-surface p-2.5 text-xs text-muted"
        >
          <div className="flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
            <span>Uploading image(s)...</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-primary" />
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {error}
        </p>
      )}

      {value.length > 0 && (
        <div
          className={
            max === 1
              ? 'grid grid-cols-1 gap-3 sm:max-w-xs'
              : 'grid grid-cols-2 gap-3 sm:grid-cols-3'
          }
        >
          {value.map((img) => {
            const isRemoving = removingId === img.id;
            return (
              <div
                key={img.id}
                className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.filename ?? 'Uploaded image'}
                  className="h-28 w-full bg-surface-muted object-cover"
                />
                <div className="flex items-center justify-between gap-2 p-2">
                  <span className="min-w-0 truncate text-xs text-muted">
                    {img.filename ?? 'Image'}
                  </span>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={isRemoving}
                    disabled={uploading || removingId !== null}
                    onClick={() => handleRemove(img.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}