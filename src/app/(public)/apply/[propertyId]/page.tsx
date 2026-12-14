import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireApplicant } from '@/lib/auth/session';
import { listApplicantProfiles } from '@/lib/domain/applicant-profiles';
import { getPublicApplicationContext } from '@/lib/domain/applications';
import { dateToInput, centsToInput } from '@/lib/labels';
import { formatMoney } from '@/lib/domain/dates';
import { searchParam } from '@/lib/actions/helpers';
import { Alert, Card, PageHeader, buttonClass, secondaryButtonClass } from '@/components/ui';
import { ApplyForm, type ApplicantProfileOption } from '@/components/apply-form';

export default async function ApplyPage({
  params,
  searchParams,
}: {
  params: Promise<{ propertyId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireApplicant();
  const { propertyId } = await params;
  const query = await searchParams;
  const property = await getPublicApplicationContext(propertyId);
  if (!property) notFound();

  const available = property.units.filter((unit) => unit.status === 'AVAILABLE');
  const presetUnit = searchParam(query, 'unitId') ?? available[0]?.id ?? '';
  const profiles = await listApplicantProfiles(user.id);
  const profileOptions: ApplicantProfileOption[] = profiles.map((profile) => ({
    id: profile.id,
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone,
    currentAddress: profile.currentAddress,
    employer: profile.employer,
    monthlyIncome: centsToInput(profile.monthlyIncomeCents),
    occupants: String(profile.occupants),
    hasPets: profile.hasPets ? 'true' : 'false',
    coResidents: profile.coResidents ?? '',
  }));
  const rentLabel = available[0]
    ? `${available[0].bedrooms} bd · ${available[0].bathrooms} ba · ${formatMoney(
        available[0].rentAmountCents,
      )}/mo`
    : '—';

  return (
    <>
      <PageHeader
        title={`Apply · ${property.name}`}
        subtitle={`${property.addressLine1}, ${property.city}`}
        actions={
          <Link href={`/listings/${property.id}`} className={secondaryButtonClass}>
            Back to listing
          </Link>
        }
      />
      <Alert error={searchParam(query, 'error')} />

      {profileOptions.length === 0 ? (
        <Card title="Applicant profile required">
          <p className="text-sm text-slate-600">
            Create an applicant profile with your Pay stub, Government ID, and Credit report before
            applying for a rental.
          </p>
          <p className="mt-4">
            <Link href="/portal/applicant-profiles" className={buttonClass}>
              Create applicant profile
            </Link>
          </p>
        </Card>
      ) : (
        <Card title="Rental application">
          <ApplyForm
            propertyId={property.id}
            unitId={presetUnit}
            rentLabel={rentLabel}
            today={dateToInput(new Date())}
            profiles={profileOptions}
          />
        </Card>
      )}
    </>
  );
}
