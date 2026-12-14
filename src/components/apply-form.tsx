'use client';

import Link from 'next/link';
import { useState } from 'react';
import { submitApplicationAction } from '@/app/(public)/apply/actions';
import { Field, buttonClass, inputClass } from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

export type ApplicantProfileOption = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  currentAddress: string;
  employer: string;
  monthlyIncome: string;
  occupants: string;
  hasPets: string;
  coResidents: string;
};

type ProfileDraft = Omit<ApplicantProfileOption, 'id'>;

export function ApplyForm({
  propertyId,
  unitId,
  rentLabel,
  today,
  profiles,
  fallbackProfile,
}: {
  propertyId: string;
  unitId: string;
  rentLabel: string;
  today: string;
  profiles: ApplicantProfileOption[];
  fallbackProfile: ProfileDraft;
}) {
  const [selectedProfileId, setSelectedProfileId] = useState(profiles[0]?.id ?? 'new');
  const selectedProfile = profiles.find((profile) => profile.id === selectedProfileId);
  const draft: ProfileDraft = selectedProfile ?? fallbackProfile;

  return (
    <form
      action={submitApplicationAction}
      className="grid gap-4 sm:grid-cols-2"
      encType="multipart/form-data"
    >
      <input type="hidden" name="propertyId" value={propertyId} />
      <input type="hidden" name="unitId" value={unitId} />
      <div className="sm:col-span-2">
        <Field
          label="Applicant profile"
          hint="Choose a saved applicant profile or create a new one."
        >
          <select
            name="profileId"
            value={selectedProfileId}
            onChange={(event) => setSelectedProfileId(event.target.value)}
            className={inputClass}
          >
            {profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.firstName} {profile.lastName} — {profile.currentAddress || profile.phone}
              </option>
            ))}
            <option value="new">Create a new profile</option>
          </select>
        </Field>
        <p className="mt-2 text-xs text-slate-500">
          <Link href="/portal/applicant-profiles" className="underline">
            Manage applicant profiles
          </Link>
        </p>
      </div>

      <Field label="Rent">
        <input value={rentLabel} readOnly className={inputClass} />
      </Field>
      <Field label="Move-in date">
        <input name="moveInDate" type="date" required defaultValue={today} className={inputClass} />
      </Field>

      <div key={selectedProfileId} className="contents">
        <Field label="First name">
          <input name="firstName" required defaultValue={draft.firstName} className={inputClass} />
        </Field>
        <Field label="Last name">
          <input name="lastName" required defaultValue={draft.lastName} className={inputClass} />
        </Field>
        <Field label="Phone">
          <input
            name="phone"
            type="tel"
            required
            defaultValue={draft.phone}
            className={inputClass}
          />
        </Field>
        <Field label="Occupants">
          <input
            name="occupants"
            type="number"
            min="1"
            required
            defaultValue={draft.occupants}
            className={inputClass}
          />
        </Field>
        <Field label="Has pets">
          <select name="hasPets" defaultValue={draft.hasPets} className={inputClass}>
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
            defaultValue={draft.coResidents}
            className={inputClass}
          />
        </Field>
        <Field label="Current address" className="sm:col-span-2">
          <input
            name="currentAddress"
            required
            defaultValue={draft.currentAddress}
            className={inputClass}
          />
        </Field>
        <Field label="Employer">
          <input name="employer" required defaultValue={draft.employer} className={inputClass} />
        </Field>
        <Field label="Monthly income" hint="Before tax, in dollars.">
          <input
            name="monthlyIncome"
            required
            defaultValue={draft.monthlyIncome}
            placeholder="6500.00"
            className={inputClass}
          />
        </Field>
      </div>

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
        Documents are stored in the owner's private S3/R2 bucket and are only visible to you and the
        property owner.
      </p>
    </form>
  );
}
