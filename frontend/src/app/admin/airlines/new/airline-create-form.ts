import { z } from 'zod';

export const airlineCreateSchema = z.object({
  name: z.string().trim().min(1, 'Enter the airline name.'),
  code: z.string().trim().min(1, 'Enter the airline code.'),
});

export type AirlineCreateFields = z.infer<typeof airlineCreateSchema>;

export const createdAirlineSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/i),
  name: z.string(),
  code: z.string(),
  logoUrl: z.string().nullable(),
  isActive: z.boolean(),
});

export type CreatedAirline = z.infer<typeof createdAirlineSchema>;

const maxLogoBytes = 5 * 1024 * 1024;

export function logoSelectionError(files: readonly Pick<File, 'type' | 'size'>[]) {
  if (files.length > 1) return 'Choose one logo.';
  const [file] = files;
  if (!file) return undefined;
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
    return 'Choose a JPG or PNG image.';
  }
  if (file.size > maxLogoBytes) return 'Choose an image that is 5 MB or smaller.';
  return undefined;
}

export function airlineCreateRequest({ name, code }: AirlineCreateFields, logo?: File) {
  if (!logo) return { json: { name, code } };

  const body = new FormData();
  body.append('name', name);
  body.append('code', code);
  body.append('logo', logo);
  return { body };
}
