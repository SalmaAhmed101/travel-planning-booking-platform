// Owner: M1 (Req: ACC-11, GEN-14)
import React from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookCheck,
  Building2,
  FileWarning,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { Card } from '@/components/ui/Card';

interface AnalyticsOverview {
  users?: {
    byRole?: Record<string, number>;
    suspendedCount?: number;
  };
  providers?: {
    activeHotels?: number;
    activeAirlines?: number;
  };
  bookings?: {
    flightsByStatus?: Record<string, number>;
    hotelsByStatus?: Record<string, number>;
  };
  community?: {
    publishedPosts?: number;
    pendingReports?: number;
  };
}

const ADMIN_SECTIONS = [
  {
    title: 'Accounts & Suspensions',
    description: 'Search users and moderators, suspend accounts, or restore access.',
    href: ROUTES.adminAccounts,
    icon: Users,
  },
  {
    title: 'Create Moderator',
    description: 'Provision airline or hotel moderator accounts with temporary passwords.',
    href: ROUTES.adminModeratorsNew,
    icon: UserPlus,
  },
  {
    title: 'Airlines & Hotels',
    description: 'Activate, deactivate, or onboard new airline and hotel providers.',
    href: ROUTES.adminProviders,
    icon: Building2,
  },
  {
    title: 'Platform Bookings',
    description: 'Inspect flight and hotel reservations across all travelers.',
    href: ROUTES.adminBookings,
    icon: BookCheck,
  },
  {
    title: 'Audit Logs',
    description: 'Review the chronological trail of all administrative actions.',
    href: ROUTES.adminAuditLogs,
    icon: Activity,
  },
  {
    title: 'Reports & Moderation',
    description: 'Resolve community abuse reports and moderate hidden content.',
    href: ROUTES.adminReports,
    icon: ShieldAlert,
  },
  {
    title: 'Content Oversight',
    description: 'Review published travel blog posts, itineraries, and reviews.',
    href: ROUTES.adminContent,
    icon: FileWarning,
  },
  {
    title: 'Platform Analytics',
    description: 'View revenue totals, booking statuses, and role distribution.',
    href: ROUTES.adminAnalytics,
    icon: BarChart3,
  },
] as const;

function sumValues(record?: Record<string, number>): number {
  if (!record) return 0;
  return Object.values(record).reduce((acc, n) => acc + (Number(n) || 0), 0);
}

export default async function AdminDashboardPage() {
  const admin = await requireRole('ADMIN');

  let overview: AnalyticsOverview | null = null;
  try {
    overview = await serverFetch<AnalyticsOverview>('/api/admin/analytics');
  } catch {
    overview = null;
  }

  const totalUsers = sumValues(overview?.users?.byRole);
  const activeProviders =
    (overview?.providers?.activeAirlines ?? 0) +
    (overview?.providers?.activeHotels ?? 0);
  const totalBookings =
    sumValues(overview?.bookings?.flightsByStatus) +
    sumValues(overview?.bookings?.hotelsByStatus);
  const pendingReports = overview?.community?.pendingReports ?? 0;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Administration Portal
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Welcome back, {admin.fullName}
        </h1>
        <p className="mt-1 text-sm text-muted">
          Manage platform accounts, travel providers, bookings, moderation queues,
          and system audit trails.
        </p>
      </div>

      {/* Live Snapshot KPIs */}
      {overview && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              Total Accounts
            </p>
            <p className="mt-2 text-2xl font-bold text-foreground">{totalUsers}</p>
            <p className="mt-1 text-xs text-muted">
              {overview.users?.suspendedCount ?? 0} suspended
            </p>
          </Card>

          <Card>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              Active Providers
            </p>
            <p className="mt-2 text-2xl font-bold text-foreground">
              {activeProviders}
            </p>
            <p className="mt-1 text-xs text-muted">
              {overview.providers?.activeAirlines ?? 0} airlines &middot;{' '}
              {overview.providers?.activeHotels ?? 0} hotels
            </p>
          </Card>

          <Card>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              Total Bookings
            </p>
            <p className="mt-2 text-2xl font-bold text-foreground">
              {totalBookings}
            </p>
            <p className="mt-1 text-xs text-muted">
              Flights &amp; hotels combined
            </p>
          </Card>

          <Card>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              Pending Reports
            </p>
            <p className="mt-2 text-2xl font-bold text-foreground">
              {pendingReports}
            </p>
            <p className="mt-1 text-xs text-muted">Awaiting admin review</p>
          </Card>
        </div>
      )}

      {/* Quick Navigation Grid */}
      <section aria-labelledby="admin-tools-heading" className="space-y-4">
        <h2
          id="admin-tools-heading"
          className="text-lg font-semibold text-foreground"
        >
          Management Tools
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {ADMIN_SECTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-5 transition-all hover:border-primary/40 hover:shadow-xs"
              >
                <div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h3 className="mt-3.5 text-base font-semibold text-foreground group-hover:text-primary">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">
                    {item.description}
                  </p>
                </div>

                <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary">
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
