import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireApplicant } from '@/lib/auth/session';
import { listApplicantProfiles } from '@/lib/domain/applicant-profiles';
import { getPublicApplicationContext } from '@/lib/domain/applications';
import { dateToInput, centsToInput } from '@/lib/labels';
import { formatMoney } from '@/lib/domain/dates';
import { searchParam } from '@/lib/actions/helpers';
import { Alert, Card, PageHeader, secondaryButtonClass } from '@/components/ui';
import { ApplyForm, type ApplicantProfileOption } from '@/components/apply-form';

function splitProfileName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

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
  const defaultName = splitProfileName(user.name);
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
  const fallbackProfile = {
    firstName: defaultName.firstName,
    lastName: defaultName.lastName,
    phone: user.phone ?? '',
    currentAddress: '',
    employer: '',
    monthlyIncome: '',
    occupants: '1',
    hasPets: 'false',
    coResidents: '',
  };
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

      <Card title="Rental application">
        <ApplyForm
          propertyId={property.id}
          unitId={presetUnit}
          rentLabel={rentLabel}
          today={dateToInput(new Date())}
          profiles={profileOptions}
          fallbackProfile={fallbackProfile}
        />
      </Card>
    </>
  );
}
