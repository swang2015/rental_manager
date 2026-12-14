import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireApplicant } from '@/lib/auth/session';
import { getPublicApplicationContext } from '@/lib/domain/applications';
import { dateToInput } from '@/lib/labels';
import { formatMoney } from '@/lib/domain/dates';
import { submitApplicationAction } from '../actions';
import { searchParam } from '@/lib/actions/helpers';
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
  const { firstName, lastName } = splitProfileName(user.name);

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
        <form
          action={submitApplicationAction}
          className="grid gap-4 sm:grid-cols-2"
          encType="multipart/form-data"
        >
          <input type="hidden" name="propertyId" value={property.id} />
          <input type="hidden" name="unitId" value={presetUnit} />
          <Field label="Rent">
            <input
              value={
                available[0]
                  ? `${available[0].bedrooms} bd · ${available[0].bathrooms} ba · ${formatMoney(
                      available[0].rentAmountCents,
                    )}/mo`
                  : '—'
              }
              readOnly
              className={inputClass}
            />
          </Field>
          <Field label="Move-in date">
            <input
              name="moveInDate"
              type="date"
              required
              defaultValue={dateToInput(new Date())}
              className={inputClass}
            />
          </Field>
          <Field label="First name">
            <input name="firstName" required defaultValue={firstName} className={inputClass} />
          </Field>
          <Field label="Last name">
            <input name="lastName" required defaultValue={lastName} className={inputClass} />
          </Field>
          <Field label="Phone">
            <input
              name="phone"
              type="tel"
              required
              defaultValue={user.phone ?? ''}
              className={inputClass}
            />
          </Field>
          <Field label="Occupants">
            <input
              name="occupants"
              type="number"
              min="1"
              defaultValue={1}
              required
              className={inputClass}
            />
          </Field>
          <Field label="Has pets">
            <select name="hasPets" defaultValue="false" className={inputClass}>
              <option value="false">No</option>
              <option value="true">Yes</option>
            </select>
          </Field>
          <Field
            label="Co-residents"
            hint="Optional. Names of other people who will live here."
            className="sm:col-span-2"
          >
            <textarea name="coResidents" rows={2} className={inputClass} />
          </Field>
          <Field label="Current address" className="sm:col-span-2">
            <input name="currentAddress" required className={inputClass} />
          </Field>
          <Field label="Employer">
            <input name="employer" required className={inputClass} />
          </Field>
          <Field label="Monthly income" hint="Before tax, in dollars.">
            <input name="monthlyIncome" required placeholder="6500.00" className={inputClass} />
          </Field>
          <Field label="Anything else?" className="sm:col-span-2">
            <textarea name="message" rows={2} className={inputClass} />
          </Field>

          <Field label="Pay stub" hint="PDF, JPEG, or PNG up to 5 MB.">
            <input
              name="paystub"
              type="file"
              accept=".pdf,image/jpeg,image/png"
              required
              className={inputClass}
            />
          </Field>
          <Field label="Government ID" hint="PDF, JPEG, or PNG up to 5 MB.">
            <input
              name="idDocument"
              type="file"
              accept=".pdf,image/jpeg,image/png"
              required
              className={inputClass}
            />
          </Field>
          <Field label="Credit report" hint="PDF, JPEG, or PNG up to 5 MB.">
            <input
              name="creditReport"
              type="file"
              accept=".pdf,image/jpeg,image/png"
              required
              className={inputClass}
            />
          </Field>

          <div className="sm:col-span-2">
            <SubmitButton className={buttonClass} pendingLabel="Submitting…">
              Submit application
            </SubmitButton>
          </div>
          <p className="text-xs text-slate-500 sm:col-span-2">
            Documents are stored in the owner's private S3/R2 bucket and are only visible to you and
            the property owner.
          </p>
        </form>
      </Card>
    </>
  );
}
