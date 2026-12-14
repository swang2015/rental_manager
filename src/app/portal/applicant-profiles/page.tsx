import Link from 'next/link';
import { requireTenant } from '@/lib/auth/session';
import {
  APPLICANT_PROFILE_DOCUMENT_KINDS,
  applicantProfileDocumentUrl,
  listApplicantProfiles,
} from '@/lib/domain/applicant-profiles';
import { documentKindLabel } from '@/lib/domain/applications';
import {
  createApplicantProfileAction,
  deleteApplicantProfileAction,
  updateApplicantProfileAction,
} from '../applicant-profile-actions';
import { searchParam } from '@/lib/actions/helpers';
import { centsToInput } from '@/lib/labels';
import {
  Alert,
  Card,
  Field,
  PageHeader,
  buttonClass,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

function splitProfileName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

export default async function ApplicantProfilesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireTenant();
  const params = await searchParams;
  const editId = searchParam(params, 'edit') ?? '';
  const profiles = await listApplicantProfiles(context.identityUser.id);
  const editing = editId ? profiles.find((profile) => profile.id === editId) : undefined;
  const user = context.identityUser;
  const defaultName = splitProfileName(user.name);

  return (
    <>
      <PageHeader
        title="Applicant profiles"
        subtitle="Save applicant details once and choose a profile when applying for a rental."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card
        title={editing ? 'Edit applicant profile' : 'Create applicant profile'}
        className="mb-6"
      >
        <form
          action={editing ? updateApplicantProfileAction : createApplicantProfileAction}
          className="grid gap-4 sm:grid-cols-2"
          encType="multipart/form-data"
        >
          {editing ? <input type="hidden" name="profileId" value={editing.id} /> : null}
          <Field label="First name">
            <input
              name="firstName"
              required
              defaultValue={editing?.firstName ?? defaultName.firstName}
              className={inputClass}
            />
          </Field>
          <Field label="Last name">
            <input
              name="lastName"
              required
              defaultValue={editing?.lastName ?? defaultName.lastName}
              className={inputClass}
            />
          </Field>
          <Field label="Phone">
            <input
              name="phone"
              type="tel"
              required
              defaultValue={editing?.phone ?? user.phone ?? ''}
              className={inputClass}
            />
          </Field>
          <Field label="Occupants">
            <input
              name="occupants"
              type="number"
              min="1"
              required
              defaultValue={editing?.occupants ?? 1}
              className={inputClass}
            />
          </Field>
          <Field label="Has pets">
            <select
              name="hasPets"
              defaultValue={editing?.hasPets ? 'true' : 'false'}
              className={inputClass}
            >
              <option value="false">No</option>
              <option value="true">Yes</option>
            </select>
          </Field>
          <Field
            label="Co-residents"
            hint="Optional. Names of other people who will live here."
            className="sm:col-span-2"
          >
            <textarea
              name="coResidents"
              rows={2}
              defaultValue={editing?.coResidents ?? ''}
              className={inputClass}
            />
          </Field>
          <Field label="Current address" className="sm:col-span-2">
            <input
              name="currentAddress"
              required
              defaultValue={editing?.currentAddress ?? ''}
              className={inputClass}
            />
          </Field>
          <Field label="Employer">
            <input
              name="employer"
              required
              defaultValue={editing?.employer ?? ''}
              className={inputClass}
            />
          </Field>
          <Field label="Monthly income" hint="Before tax, in dollars.">
            <input
              name="monthlyIncome"
              required
              defaultValue={editing ? centsToInput(editing.monthlyIncomeCents) : ''}
              placeholder="6500.00"
              className={inputClass}
            />
          </Field>
          {(
            [
              ['paystub', 'PAYSTUB'],
              ['idDocument', 'ID'],
              ['creditReport', 'CREDIT_REPORT'],
            ] as const
          ).map(([name, kind]) => {
            const existingDocument = editing?.documents.find((document) => document.kind === kind);
            return (
              <Field
                key={name}
                label={documentKindLabel(kind)}
                hint={
                  editing
                    ? existingDocument
                      ? `Current: ${existingDocument.filename}. Leave blank to keep it.`
                      : 'Required. PDF, JPEG, or PNG up to 5 MB.'
                    : 'Required. PDF, JPEG, or PNG up to 5 MB.'
                }
              >
                <input
                  name={name}
                  type="file"
                  accept=".pdf,image/jpeg,image/png"
                  required={!editing}
                  className={inputClass}
                />
              </Field>
            );
          })}
          <p className="text-xs text-slate-500 sm:col-span-2">
            Documents are stored privately in your tenant storage and are only visible to you and
            the property owner. Each file can be up to 5 MB. Replacing a file removes the old one,
            and deleting a profile removes its stored files.
          </p>
          <div className="flex flex-wrap gap-3 sm:col-span-2">
            <SubmitButton className={buttonClass} pendingLabel="Saving…">
              {editing ? 'Save changes' : 'Create applicant profile'}
            </SubmitButton>
            {editing ? (
              <Link href="/portal/applicant-profiles" className={secondaryButtonClass}>
                Cancel
              </Link>
            ) : null}
          </div>
        </form>
      </Card>

      <Card title={`Saved profiles (${profiles.length})`}>
        {profiles.length === 0 ? (
          <p className="text-sm text-slate-600">
            No applicant profiles yet. Create one above to use when applying for a rental.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {profiles.map((profile) => (
              <li
                key={profile.id}
                className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="text-sm">
                  <p className="font-medium text-slate-900">
                    {profile.firstName} {profile.lastName}
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    {profile.phone} · {profile.currentAddress}
                  </p>
                  <p className="mt-0.5 text-slate-500">
                    {profile.employer} · ${centsToInput(profile.monthlyIncomeCents)}/mo ·{' '}
                    {profile.occupants} occupant{profile.occupants === 1 ? '' : 's'} ·{' '}
                    {profile.hasPets ? 'Has pets' : 'No pets'}
                  </p>
                  {profile.coResidents ? (
                    <p className="mt-0.5 text-slate-500">Co-residents: {profile.coResidents}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {APPLICANT_PROFILE_DOCUMENT_KINDS.map((kind) => {
                      const document = profile.documents.find((item) => item.kind === kind);
                      const label = documentKindLabel(kind);
                      if (!document) {
                        return (
                          <span
                            key={kind}
                            className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-800"
                          >
                            {label}: missing
                          </span>
                        );
                      }
                      const url = applicantProfileDocumentUrl(document.id);
                      return (
                        <a
                          key={kind}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          title={`Preview ${label}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700 no-underline hover:border-sky-300 hover:bg-sky-50"
                        >
                          {document.contentType.startsWith('image/') ? (
                            <img
                              src={url}
                              alt=""
                              className="h-6 w-6 rounded border border-slate-200 object-cover"
                            />
                          ) : (
                            <span className="flex h-6 w-6 items-center justify-center rounded bg-sky-100 text-[9px] font-semibold text-sky-800">
                              PDF
                            </span>
                          )}
                          <span className="font-medium">{label}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <Link
                    href={`/portal/applicant-profiles?edit=${profile.id}`}
                    className="underline"
                  >
                    Edit
                  </Link>
                  <form action={deleteApplicantProfileAction}>
                    <input type="hidden" name="profileId" value={profile.id} />
                    <SubmitButton
                      className="text-rose-700 underline"
                      confirm="Delete this applicant profile?"
                    >
                      Delete
                    </SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
