import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getActingUser } from '@/lib/auth/session';
import { listApplicationsForApplicant } from '@/lib/domain/applications';
import { Alert, Badge, Card, PageHeader } from '@/components/ui';
import { searchParam } from '@/lib/actions/helpers';

const STATUS_TONE: Record<string, 'amber' | 'green' | 'red' | 'gray'> = {
  SUBMITTED: 'amber',
  APPROVED: 'green',
  DECLINED: 'red',
  WITHDRAWN: 'gray',
};

export default async function MyApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const session = await getActingUser();
  if (!session) redirect('/sign-in?returnTo=%2Fmy-applications');
  const user = session.actingUser;

  const applications = await listApplicationsForApplicant(user.id);

  return (
    <>
      <PageHeader
        title="My applications"
        subtitle="Rental applications you submitted and their current status."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />
      <Card title="Applications">
        {applications.length === 0 ? (
          <p className="text-sm text-slate-600">
            No applications yet. <Link href="/listings">Browse rentals</Link> to apply.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {applications.map((application) => (
              <div
                key={application.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-medium">{application.property.name}</p>
                  <p className="text-sm text-slate-600">
                    {application.property.addressLine1}, {application.property.city} · submitted{' '}
                    {application.createdAt.toISOString().slice(0, 10)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={STATUS_TONE[application.status] ?? 'gray'}>
                    {application.status.toLowerCase()}
                  </Badge>
                  <span className="text-sm text-slate-600">
                    {application.documents.length} document
                    {application.documents.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
