// Owner: M7 (Req: GEN-10). Hide or delete any post, comment, review or itinerary (admin only via the admin layout).
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { ContentModerationForm } from '@/features/community/ContentModerationForm';
import { parseReportType } from '@/features/community/report-utils';

export const metadata = { title: 'Moderate content' };

export default async function AdminContentPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; id?: string }>;
}) {
  const sp = await searchParams;
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <p className="mb-2 text-sm">
        <Link href="/admin/reports" className="text-primary hover:underline">
          &larr; Reports
        </Link>
      </p>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">
        Moderate content
      </h1>
      <Card>
        <ContentModerationForm
          initialType={parseReportType(sp.type)}
          initialId={(sp.id ?? '').trim()}
        />
      </Card>
    </main>
  );
}