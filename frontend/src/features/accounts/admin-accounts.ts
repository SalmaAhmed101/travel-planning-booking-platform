// Owner: M2 (Req: ACC-14, ACC-15, ACC-16, ACC-07a)
// Shared helpers for /admin/accounts (no React here, so it is unit-tested).

export const ROLE_OPTIONS = [
  { value: 'REGISTERED_USER', label: 'Traveller' },
  { value: 'HOTEL_MODERATOR', label: 'Hotel moderator' },
  { value: 'AIRLINE_MODERATOR', label: 'Airline moderator' },
  { value: 'ADMIN', label: 'Administrator' },
] as const;

export const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'DEACTIVATED', label: 'Deactivated' },
] as const;

export type AccountRole = (typeof ROLE_OPTIONS)[number]['value'];
export type AccountStatus = (typeof STATUS_OPTIONS)[number]['value'];

/** One row of GET /api/admin/accounts (backend toPublicUser). */
export interface AdminAccount extends Record<string, unknown> {
  id: string;
  email: string;
  fullName: string;
  role: AccountRole;
  accountStatus: AccountStatus;
  providerType: 'airline' | 'hotel' | null;
  providerId: string | null;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
}

export interface AdminAccountsPage {
  items: AdminAccount[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AccountFilters {
  search: string;
  role: AccountRole | '';
  status: AccountStatus | '';
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

/** Reads the page's searchParams, dropping anything the backend would reject. */
export function parseAccountFilters(params: RawParams): AccountFilters {
  const role = first(params.role);
  const status = first(params.status);
  const page = Number.parseInt(first(params.page), 10);
  return {
    search: first(params.search).slice(0, 100),
    role: ROLE_OPTIONS.some((r) => r.value === role) ? (role as AccountRole) : '',
    status: STATUS_OPTIONS.some((s) => s.value === status)
      ? (status as AccountStatus)
      : '',
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** Query string for the backend and for links (empty values left out). */
export function accountsQuery(
  filters: AccountFilters,
  overrides: Partial<AccountFilters> = {},
): string {
  const f = { ...filters, ...overrides };
  const q = new URLSearchParams();
  if (f.search) q.set('search', f.search);
  if (f.role) q.set('role', f.role);
  if (f.status) q.set('status', f.status);
  if (f.page > 1) q.set('page', String(f.page));
  const s = q.toString();
  return s ? `?${s}` : '';
}

export function roleLabel(role: string): string {
  return ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role;
}

export function statusLabel(status: string): string {
  return STATUS_OPTIONS.find((s) => s.value === status)?.label ?? status;
}

/** What the admin may do with an account (mirrors the backend rules). */
export function allowedActions(account: Pick<AdminAccount, 'role' | 'accountStatus'>) {
  if (account.role === 'ADMIN') {
    return { suspend: false, reactivate: false, resetPassword: false };
  }
  return {
    suspend: account.accountStatus === 'ACTIVE',
    reactivate: account.accountStatus === 'SUSPENDED',
    resetPassword: account.accountStatus !== 'DEACTIVATED',
  };
}

export const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

// no look-alike characters (0/O, 1/l/I) so it can be read out to the user
const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';

function pick(chars: string, random: () => number): string {
  return chars[Math.floor(random() * chars.length)];
}

/** A temporary password that always passes the password rule (ACC-07a). */
export function generateTemporaryPassword(
  length = 12,
  random: () => number = secureRandom,
): string {
  const all = LETTERS + DIGITS;
  const chars = [pick(LETTERS, random), pick(DIGITS, random)];
  while (chars.length < Math.max(8, length)) chars.push(pick(all, random));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function secureRandom(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}
