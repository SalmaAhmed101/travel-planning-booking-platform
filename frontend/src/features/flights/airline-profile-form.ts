import { z } from 'zod';

export const MAX_AIRLINE_LOGO_BYTES = 5 * 1024 * 1024;

export const airlineProfileSchema = z.object({
  name: z.string().trim().min(1, 'Enter the airline name.'),
  code: z.string().trim().min(1, 'Enter the airline code.'),
});

export type AirlineProfileFields = z.infer<typeof airlineProfileSchema>;

export function airlineLogoSelectionError(files: readonly Pick<File, 'size' | 'type'>[]) {
  if (files.length > 1) return 'Choose one logo.';
  const [file] = files;
  if (!file) return undefined;
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
    return 'Choose a JPG or PNG image.';
  }
  if (file.size > MAX_AIRLINE_LOGO_BYTES) return 'Choose an image that is 5 MB or smaller.';
  return undefined;
}

export function airlineProfilePatch(
  saved: AirlineProfileFields,
  draft: AirlineProfileFields,
  logo?: File,
) {
  const name = draft.name.trim();
  const code = draft.code.trim();
  const changes = {
    ...(name !== saved.name && { name }),
    ...(code !== saved.code && { code }),
  };

  if (logo) {
    const body = new FormData();
    if (changes.name !== undefined) body.append('name', changes.name);
    if (changes.code !== undefined) body.append('code', changes.code);
    body.append('logo', logo);
    return { body };
  }
  return changes.name !== undefined || changes.code !== undefined ? { json: changes } : null;
}
