// Owner: M2 (Req: ACC-04)
// Dynamic SSR: the admin's landing page (homePath for ADMIN) with a card for every admin page.
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  BarChart3,
  BookOpenCheck,
  Building2,
  ClipboardList,
  Flag,
  Hotel,
  Plane,
  ScrollText,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import type { AdminAccountsPage } from '@/features/accounts/admin-accounts';

export const metadata: Metadata = {
  title: 'Admin | Safarny',
  robots: { index: false },
};

interface AdminCard {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

const SECTIONS: { title: string; cards: AdminCard[] }[] = [
  {
    title: 'Accounts',
    cards: [
      { href: ROUTES.adminAccounts, title: 'Accounts', description: 'Search users and moderators, suspend or reactivate, reset passwords.', icon: Users },
      { href: ROUTES.adminModeratorsNew, title: 'New moderator', description: 'Create a hotel or airline moderator with a temporary password.', icon: UserPlus },
    ],
  },
  {
    title: 'Providers',
    cards: [
      { href: ROUTES.adminProviders, title: 'Providers', description: 'Deactivate or reactivate hotels and airlines.', icon: Building2 },
      { href: ROUTES.adminAirlinesNew, title: 'New airline', description: 'Add an airline to the platform.', icon: Plane },
      { href: ROUTES.adminHotelsNew, title: 'New hotel', description: 'Add a hotel to the platform.', icon: Hotel },
    ],
  },
  {
    title: 'Bookings & reports',
    cards: [
      { href: ROUTES.adminBookings, title: 'Bookings', description: 'Read-only list of every flight and hotel booking.', icon: BookOpenCheck },
      { href: ROUTES.adminAnalytics, title: 'Analytics', description: 'Bookings and revenue per provider.', icon: BarChart3 },
    ],
  },
  {
    title: 'Community & logs',
    cards: [
      { href: ROUTES.adminReports, title: 'Reports', description: 'Review reported posts, comments and reviews.', icon: Flag },
      { href: ROUTES.adminContent, title: 'Content', description: 'Manage published community content.', icon: ClipboardList },
      { href: ROUTES.adminAuditLogs, title: 'Audit logs', description: 'Every admin and moderator action, newest first.', icon: ScrollText },
    ],
  },
];

async function countAccounts(query: string): Promise<number | null> {
  try {
    const res = await serverFetch<AdminAccountsPage>(`/api/admin/accounts${query}`);
    return res.total;
  } catch {
    return null; // the cards still work without the numbers
  }
}

export default async function AdminHomePage() {
  const admin = await requireRole('ADMIN');
  const [total, suspended, hotelMods, airlineMods] = await Promise.all([
    countAccounts(''),
    countAccounts('?status=SUSPENDED'),
    countAccounts('?role=HOTEL_MODERATOR'),
    countAccounts('?role=AIRLINE_MODERATOR'),
  ]);
  const moderators =
    hotelMods === null || airlineMods === null ? null : hotelMods + airlineMods;

  const stats = [
    { label: 'Accounts', value: total, href: ROUTES.adminAccounts },
    { label: 'Moderators', value: moderators, href: ROUTES.adminAccounts },
    { label: 'Suspended', value: suspended, href: `${ROUTES.adminAccounts}?status=SUSPENDED` },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Admin home
        </h1>
        <p className="mt-1 text-sm text-muted">
          Signed in as {admin.fullName}. Choose what you want to manage.
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/40"
          >
            <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
              {s.label}
            </dt>
            <dd className="mt-1 text-2xl font-semibold text-foreground">
              {s.value ?? '—'}
            </dd>
          </Link>
        ))}
      </dl>

      {SECTIONS.map((section) => (
        <section key={section.title} aria-labelledby={`admin-${section.title}`}>
          <h2
            id={`admin-${section.title}`}
            className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted"
          >
            {section.title}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {section.cards.map((card) => (
              <li key={card.href}>
                <Link
                  href={card.href}
                  className="group flex h-full items-start gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <card.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-medium text-foreground group-hover:text-primary">
                      {card.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">
                      {card.description}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
