// Owner: M2 (Req: ACC-15, ACC-13)
// Helpers for /admin/providers and /admin/moderators/new (no React here, so it is unit-tested).

export type ProviderKind = 'hotel' | 'airline';

/** One row of GET /api/admin/providers. */
export interface AdminProvider extends Record<string, unknown> {
  id: string;
  type: ProviderKind;
  name: string;
  isActive: boolean;
  code: string | null;
  city: string | null;
  countryCode: string | null;
  starClass: number | null;
  moderatorCount: number;
}

export interface AdminProvidersPage {
  items: AdminProvider[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ProviderFilters {
  search: string;
  type: ProviderKind | '';
  status: 'active' | 'inactive' | '';
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

function asKind(value: string): ProviderKind | '' {
  return value === 'hotel' || value === 'airline' ? value : '';
}

/** Reads the page's searchParams, dropping anything the backend would reject. */
export function parseProviderFilters(params: RawParams): ProviderFilters {
  const status = first(params.status);
  const page = Number.parseInt(first(params.page), 10);
  return {
    search: first(params.search).slice(0, 100),
    type: asKind(first(params.type)),
    status: status === 'active' || status === 'inactive' ? status : '',
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** Query string for the backend and for links (empty values left out). */
export function providersQuery(
  filters: ProviderFilters,
  overrides: Partial<ProviderFilters> = {},
): string {
  const f = { ...filters, ...overrides };
  const q = new URLSearchParams();
  if (f.search) q.set('search', f.search);
  if (f.type) q.set('type', f.type);
  if (f.status) q.set('status', f.status);
  if (f.page > 1) q.set('page', String(f.page));
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** "Cairo, EG · 4★" for hotels, "Code MS" for airlines. */
export function providerDetails(p: Pick<AdminProvider, 'type' | 'code' | 'city' | 'countryCode' | 'starClass'>): string {
  if (p.type === 'airline') return p.code ? `Code ${p.code}` : '';
  const city = p.city ? p.city.charAt(0).toUpperCase() + p.city.slice(1) : '';
  const place = [city, p.countryCode].filter(Boolean).join(', ');
  const stars = p.starClass ? `${p.starClass}★` : '';
  return [place, stars].filter(Boolean).join(' · ');
}

export const MODERATOR_ROLE_FOR: Record<ProviderKind, 'HOTEL_MODERATOR' | 'AIRLINE_MODERATOR'> = {
  hotel: 'HOTEL_MODERATOR',
  airline: 'AIRLINE_MODERATOR',
};

export interface ModeratorPrefill {
  type: ProviderKind;
  providerId: string | null;
  providerName: string | null;
}

/** ?type=hotel&providerId=...&providerName=... from the providers page. */
export function parseModeratorPrefill(params: RawParams): ModeratorPrefill {
  const id = first(params.providerId);
  const name = first(params.providerName).slice(0, 100);
  const valid = /^[a-f0-9]{24}$/i.test(id);
  return {
    type: asKind(first(params.type)) || 'hotel',
    providerId: valid ? id : null,
    providerName: valid && name ? name : null,
  };
}

/** Link from a provider row to the new-moderator form, pre-filled. */
export function newModeratorHref(p: Pick<AdminProvider, 'id' | 'type' | 'name'>): string {
  const q = new URLSearchParams({ type: p.type, providerId: p.id, providerName: p.name });
  return `/admin/moderators/new?${q.toString()}`;
}
