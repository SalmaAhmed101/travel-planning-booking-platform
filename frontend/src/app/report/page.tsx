// Owner: M7 (Req: GEN-09, ACC-10). Guests go to login and come back here.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth-redirect';
import { getSession } from '@/lib/session';
import { ErrorState } from '@/components/ui/feedback';
import { ReportForm } from '@/features/community/ReportForm';
import { isObjectId, parseReportType } from '@/features/community/report-utils';

export const metadata = { title: 'Report content' };

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; id?: string }>;
}) {
  const sp = await searchParams;
  const type = parseReportType(sp.type);
  const id = (sp.id ?? '').trim();

  if (!type || !isObjectId(id)) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8">
        <ErrorState message="This report link is not valid." />
        <p className="mt-4 text-center">
          <Link href="/blog" className="text-sm font-medium text-primary hover:underline">
            Back to the blog
          </Link>
        </p>
      </main>
    );
  }

  const session = await getSession();
  if (!session) {
    redirect(loginHref(`/report?type=${type}&id=${id}`));
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-semibold text-foreground">
        Report content
      </h1>
      <ReportForm type={type} id={id} />
    </main>
  );
}