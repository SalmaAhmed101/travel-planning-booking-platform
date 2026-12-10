// Owner: M4 (Req: HTL-01, GEN-08)
import { z } from 'zod';

export const MAX_HOTEL_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png'];

export const COMMON_AMENITIES = [
  'wifi',
  'pool',
  'parking',
  'breakfast',
  'gym',
  'spa',
  'restaurant',
  'bar',
  'air-conditioning',
  'airport-shuttle',
  'pet-friendly',
  'room-service',
];

export function amenityLabel(key: string): string {
  const text = key.replace(/-/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const hotelProfileSchema = z.object({
  name: z.string().trim().min(1, 'Enter the hotel name').max(120, 'At most 120 characters'),
  address: z.string().trim().min(1, 'Enter the address').max(250, 'At most 250 characters'),
  country_code: z.string().min(1, 'Choose a country'),
  city_id: z.string().min(1, 'Choose a city'),
  description: z.string().max(2000, 'At most 2000 characters'),
  starClass: z.string().regex(/^[1-5]$/, 'Choose 1 to 5 stars'),
  amenities: z.array(z.string()),
});

export type HotelProfileValues = z.infer<typeof hotelProfileSchema>;

export function photoIdFromUrl(url: string): string {
  return url.split('/').pop() ?? url;
}

export function photoSelectionError(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return `${file.name}: only JPG and PNG images are allowed`;
  if (file.size > MAX_PHOTO_BYTES) return `${file.name}: the file is larger than 5 MB`;
  return null;
}
