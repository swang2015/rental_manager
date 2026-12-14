import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireVerifiedOwner } from '@/lib/auth/session';
import {
  applicationDownloadUrl,
  documentKindLabel,
  getApplication,
} from '@/lib/domain/applications';
import { formatMoney } from '@/lib/domain/dates';
import { approveApplicationAction, declineApplicationAction } from '../../application-actions';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
  Badge,
  Card,
  Field,
  PageHeader,
  buttonClass,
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

export default async function ApplicationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireVerifiedOwner();
  const { id } = await params;
  const query = await searchParams;
  const application = await getApplication(id);
  if (!application || application.ownerUserId !== context.ownerUserId) notFound();

  return (
    <>
      <PageHeader
        title={`${application.firstName} ${application.lastName}`}
        subtitle={`${application.property.name} · submitted ${application.createdAt
          .toISOString()
          .slice(0, 10)}`}
        actions={
          <Link href="/applications" className={secondaryButtonClass}>
            Back to applications
          </Link>
        }
      />
      <Alert error={searchParam(query, 'error')} ok={searchParam(query, 'ok')} />

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card title="Applicant" className="lg:col-span-2">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd>{application.email}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Phone</dt>
              <dd>{application.phone}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Current address</dt>
              <dd>{application.currentAddress}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Employer</dt>
              <dd>{application.employer}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Monthly income</dt>
              <dd>{formatMoney(application.monthlyIncomeCents)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Move-in date</dt>
              <dd>{application.moveInDate.toISOString().slice(0, 10)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Occupants</dt>
              <dd>{application.occupants}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Has pets</dt>
              <dd>{application.hasPets ? 'Yes' : 'No'}</dd>
            </div>
            {application.coResidents ? (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Co-residents</dt>
                <dd className="whitespace-pre-line">{application.coResidents}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd>
                <Badge tone={TONE[application.status] ?? 'gray'}>
                  {application.status.toLowerCase()}
                </Badge>
              </dd>
            </div>
            {application.message ? (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Message</dt>
                <dd className="whitespace-pre-line">{application.message}</dd>
              </div>
            ) : null}
            {application.decisionNote ? (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Decision note</dt>
                <dd>{application.decisionNote}</dd>
              </div>
            ) : null}
          </dl>
        </Card>

        <Card title="Documents">
          <ul className="space-y-2 text-sm">
            {application.documents.map((document) => (
              <li key={document.id} className="flex items-center justify-between gap-2">
                <span>{documentKindLabel(document.kind)}</span>
                <a
                  href={applicationDownloadUrl(application.id, document.id)}
                  className="font-medium text-slate-900 underline"
                >
                  Download
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Documents are private to you and the applicant.
          </p>
        </Card>
      </div>

      {application.status === 'SUBMITTED' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Approve">
            <form action={approveApplicationAction} className="grid gap-3">
              <input type="hidden" name="applicationId" value={application.id} />
              <Field label="Note to applicant (optional)">
                <textarea name="note" rows={2} className={inputClass} />
              </Field>
              <SubmitButton
                className={buttonClass}
                confirm="Approve this application and create a draft lease?"
              >
                Approve application
              </SubmitButton>
            </form>
          </Card>
          <Card title="Decline">
            <form action={declineApplicationAction} className="grid gap-3">
              <input type="hidden" name="applicationId" value={application.id} />
              <Field label="Reason (optional)">
                <textarea name="note" rows={2} className={inputClass} />
              </Field>
              <SubmitButton
                className="text-sm text-rose-700 underline"
                confirm="Decline this application?"
              >
                Decline application
              </SubmitButton>
            </form>
          </Card>
        </div>
      ) : null}
    </>
  );
}
