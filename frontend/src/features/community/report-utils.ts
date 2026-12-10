// Owner: M7 (Req: GEN-09, GEN-10). Types and helpers for reports and moderation.

export const REPORT_TYPES = ['post', 'comment', 'review', 'itinerary'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_TYPE_LABEL: Record<ReportType, string> = {
  post: 'Post',
  comment: 'Comment',
  review: 'Review',
  itinerary: 'Itinerary',
};

export function parseReportType(value?: string | null): ReportType | null {
  const t = (value ?? '').trim().toLowerCase();
  return (REPORT_TYPES as readonly string[]).includes(t)
    ? (t as ReportType)
    : null;
}

export function isObjectId(value: string): boolean {
  return /^[a-f\d]{24}$/i.test(value.trim());
}

export type ReportStatusValue = 'PENDING' | 'DISMISSED' | 'RESOLVED';

export interface AdminReport {
  _id: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: ReportStatusValue;
  resolutionNote?: string;
  resolvedAt?: string | null;
  createdAt?: string;
  reporter?: { id: string; fullName: string | null };
}

// where an admin can look at the reported thing (comments and reviews have no own page)
export function viewHref(type: string, id: string): string | null {
  const t = type.toLowerCase();
  if (t === 'post') return `/blog/${id}`;
  if (t === 'itinerary') return `/explore/itineraries/${id}`;
  return null;
}