import Link from 'next/link';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { listApplicationsForOwner } from '@/lib/domain/applications';
import { formatMoney } from '@/lib/domain/dates';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
  Badge,
  Card,
  EmptyRow,
  Field,
  PageHeader,
  Table,
  TextLink,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

const TONE: Record<string, 'amber' | 'green' | 'red' | 'gray'> = {
  SUBMITTED: 'amber',
  APPROVED: 'green',
  DECLINED: 'red',
  WITHDRAWN: 'gray',
};

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireVerifiedOwner();
  const params = await searchParams;
  const status = searchParam(params, 'status') ?? '';
  const applications = await listApplicationsForOwner(
    context.ownerUserId,
    status || undefined,
  );

  return (
    <>
      <PageHeader
        title="Applications"
        subtitle="Rental applications with income details and uploaded documents."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card className="mb-6">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <Field label="Status" className="w-48">
            <select name="status" defaultValue={status} className={inputClass}>
              <option value="">Any</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="APPROVED">Approved</option>
              <option value="DECLINED">Declined</option>
            </select>
          </Field>
          <SubmitButton className={secondaryButtonClass}>Filter</SubmitButton>
        </form>
      </Card>

      <Card title={`Applications (${applications.length})`}>
        <Table head={['Applicant', 'Property', 'Income', 'Documents', 'Submitted', 'Status', '']}>
          {applications.length === 0 ? (
            <EmptyRow colSpan={7}>No applications match this view.</EmptyRow>
          ) : (
            applications.map((application) => (
              <tr key={application.id}>
                <td className="px-2 py-2">
                  <TextLink href={`/applications/${application.id}`}>
                    {application.firstName} {application.lastName}
                  </TextLink>
                  <p className="text-xs text-slate-500">{application.email}</p>
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {application.property.name}
                  <span className="block text-xs">{application.property.city}</span>
                </td>
                <td className="px-2 py-2">{formatMoney(application.monthlyIncomeCents)}/mo</td>
                <td className="px-2 py-2">{application._count.documents}</td>
                <td className="px-2 py-2 text-slate-600">
                  {application.createdAt.toISOString().slice(0, 10)}
                </td>
                <td className="px-2 py-2">
                  <Badge tone={TONE[application.status] ?? 'gray'}>
                    {application.status.toLowerCase()}
                  </Badge>
                </td>
                <td className="px-2 py-2 text-right">
                  <Link href={`/applications/${application.id}`} className="text-sm">
                    Open
                  </Link>
                </td>
              </tr>
            ))
          )}
        </Table>
      </Card>
    </>
  );
}
