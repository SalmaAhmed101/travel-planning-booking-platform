export type Role =
  | 'USER'
  | 'ADMIN'
  | 'AIRLINE_MODERATOR'
  | 'HOTEL_MODERATOR';

export type BookingStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'EXPIRED'
  | 'CANCELLED';

export type ProviderType = 'AIRLINE' | 'HOTEL';

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  providerType?: ProviderType | null;
  providerId?: string | null;
  preferredCurrency?: string;
  mustChangePassword?: boolean;
}

export interface UploadedImage {
  id: string;
  url: string;
  filename?: string;
}