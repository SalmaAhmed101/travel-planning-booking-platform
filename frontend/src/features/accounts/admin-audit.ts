// Owner: M2 (Req: GEN-07)
// Helpers for /admin/audit-logs (no React here, so it is unit-tested).
// GET /api/admin/audit-logs (Member 1's audit module) returns every entry,
// newest first; filtering and paging happen here so that module stays unchanged.

export interface AuditLogEntry {
  _id: string;
  performedBy: { _id: string; email: string; fullName: string; role: string } | string | null;
  action: string;
  targetEntity: string;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditFilters {
  search: string;
  action: string;
  from: string;
  to: string;
  page: number;
}

export const AUDIT_PAGE_SIZE = 10;

const ACTION_LABELS: Record<string, string> = {
  ACCOUNT_SUSPENDED: 'Account suspended',
  ACCOUNT_REACTIVATED: 'Account reactivated',
  PASSWORD_RESET: 'Temporary password set',
  MODERATOR_CREATED: 'Moderator created',
  PROVIDER_DEACTIVATED: 'Provider deactivated',
  PROVIDER_REACTIVATED: 'Provider reactivated',
};

export function actionLabel(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const words = action.toLowerCase().split('_').filter(Boolean).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type ActionTone = 'danger' | 'success' | 'warning' | 'neutral';

export function actionTone(action: string): ActionTone {
  if (/SUSPEND|DEACTIVAT|DELETE|HIDE|REMOVE/.test(action)) return 'danger';
  if (/REACTIVAT|CREATE|RESTORE/.test(action)) return 'success';
  if (/PASSWORD|RESET/.test(action)) return 'warning';
  return 'neutral';
}

type RawParams = Record<string, string | string[] | undefined>;

// kept here (not imported) so `node --test` can load this file on its own
function isoDateOrEmpty(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
    ? value
    : '';
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

export function parseAuditFilters(params: RawParams): AuditFilters {
  const page = Number.parseInt(first(params.page), 10);
  return {
    search: first(params.search).slice(0, 100),
    action: /^[A-Z_]{1,60}$/.test(first(params.action)) ? first(params.action) : '',
    from: isoDateOrEmpty(first(params.from)),
    to: isoDateOrEmpty(first(params.to)),
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export function auditQuery(filters: AuditFilters, overrides: Partial<AuditFilters> = {}): string {
  const f = { ...filters, ...overrides };
  const q = new URLSearchParams();
  if (f.search) q.set('search', f.search);
  if (f.action) q.set('action', f.action);
  if (f.from) q.set('from', f.from);
  if (f.to) q.set('to', f.to);
  if (f.page > 1) q.set('page', String(f.page));
  const s = q.toString();
  return s ? `?${s}` : '';
}

export function actor(entry: AuditLogEntry): { name: string; email: string } {
  const p = entry.performedBy;
  if (p && typeof p === 'object') return { name: p.fullName, email: p.email };
  return { name: 'Unknown', email: typeof p === 'string' ? p : '' };
}

/** Short "key: value" notes from the metadata (ids are left out). */
export function metadataNotes(meta: AuditLogEntry['metadata']): string[] {
  if (!meta) return [];
  const notes: string[] = [];
  for (const [key, value] of Object.entries(meta)) {
    if (value === null || value === undefined || value === '') continue;
    if (/id$/i.test(key) || typeof value === 'object') continue;
    const label = key.replace(/([A-Z])/g, ' $1').toLowerCase();
    // enum values such as AIRLINE_MODERATOR read as "Airline moderator"
    const text =
      typeof value === 'string' && /^[A-Z][A-Z_]+$/.test(value)
        ? value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, ' ')
        : String(value);
    notes.push(`${label.charAt(0).toUpperCase()}${label.slice(1)}: ${text}`);
  }
  return notes;
}

/** Filters (UTC dates, inclusive) and returns one page, newest first. */
export function filterAuditLogs(logs: AuditLogEntry[], f: AuditFilters) {
  const search = f.search.toLowerCase();
  const fromMs = f.from ? Date.parse(`${f.from}T00:00:00.000Z`) : null;
  const toMs = f.to ? Date.parse(`${f.to}T23:59:59.999Z`) : null;

  const matching = logs
    .filter((e) => {
      if (f.action && e.action !== f.action) return false;
      const t = Date.parse(e.createdAt);
      if (fromMs !== null && !(t >= fromMs)) return false;
      if (toMs !== null && !(t <= toMs)) return false;
      if (search) {
        const who = actor(e);
        const text = [
          who.name,
          who.email,
          e.targetEntity,
          e.targetId ?? '',
          actionLabel(e.action),
          ...metadataNotes(e.metadata),
        ]
          .join(' ')
          .toLowerCase();
        if (!text.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const total = matching.length;
  const totalPages = Math.ceil(total / AUDIT_PAGE_SIZE);
  const page = Math.min(f.page, Math.max(totalPages, 1));
  return {
    items: matching.slice((page - 1) * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE),
    page,
    pageSize: AUDIT_PAGE_SIZE,
    total,
    totalPages,
    actions: [...new Set(logs.map((e) => e.action))].sort(),
  };
}
