import Link from 'next/link';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { listProperties } from '@/lib/domain/properties';
import { listRequests } from '@/lib/domain/maintenance';
import { createHomeRequestAction } from './actions';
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
  buttonClass,
  inputClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';
import {
  PRIORITY_LABEL,
  REQUEST_STATUS_LABEL,
  priorityTone,
  requestStatusTone,
} from '@/lib/labels';

const CATEGORIES = [
  'Plumbing',
  'Electrical',
  'Heating',
  'Appliance',
  'Structural',
  'Pest',
  'Other',
];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireVerifiedOwner();
  const params = await searchParams;

  const [properties, requests] = await Promise.all([
    listProperties(context.db, { type: 'RESIDENCE' }),
    listRequests(context.db, { propertyType: 'RESIDENCE' }),
  ]);

  return (
    <>
      <PageHeader
        title="My home"
        subtitle="Maintenance for the property you live in. Work orders use the shared vendor directory."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      {properties.length === 0 ? (
        <Card title="No self-occupied property yet">
          <p className="text-sm text-slate-600">
            Add one from <TextLink href="/properties">Properties</TextLink> and choose the{' '}
            <strong>Self-occupied</strong> type. It will appear here instead of in the rental
            portfolio.
          </p>
        </Card>
      ) : (
        <div className="grid gap-6">
          <Card title="Report an issue">
            <form action={createHomeRequestAction} className="grid gap-4 sm:grid-cols-2">
              <Field label="Property">
                <select name="propertyId" required className={inputClass}>
                  {properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Category">
                <select name="category" required defaultValue="Plumbing" className={inputClass}>
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Priority">
                <select name="priority" defaultValue="MEDIUM" className={inputClass}>
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </Field>
              <div className="hidden sm:block" />
              <Field label="What is wrong?" className="sm:col-span-2">
                <textarea name="description" rows={3} required className={inputClass} />
              </Field>
              <div className="sm:col-span-2">
                <SubmitButton className={buttonClass} pendingLabel="Submitting…">
                  Submit request
                </SubmitButton>
              </div>
            </form>
          </Card>

          <Card title="Home maintenance">
            <Table head={['Issue', 'Property', 'Category', 'Priority', 'Status', 'Vendor', '']}>
              {requests.length === 0 ? (
                <EmptyRow colSpan={7}>No home maintenance requests yet.</EmptyRow>
              ) : (
                requests.map((request) => (
                  <tr key={request.id}>
                    <td className="px-2 py-2">
                      <TextLink href={`/maintenance/${request.id}`}>
                        {request.description.length > 60
                          ? `${request.description.slice(0, 60)}…`
                          : request.description}
                      </TextLink>
                    </td>
                    <td className="px-2 py-2 text-slate-600">{request.property.name}</td>
                    <td className="px-2 py-2 text-slate-600">{request.category}</td>
                    <td className="px-2 py-2">
                      <Badge tone={priorityTone(request.priority)}>
                        {PRIORITY_LABEL[request.priority]}
                      </Badge>
                    </td>
                    <td className="px-2 py-2">
                      <Badge tone={requestStatusTone(request.status)}>
                        {REQUEST_STATUS_LABEL[request.status]}
                      </Badge>
                    </td>
                    <td className="px-2 py-2 text-slate-600">
                      {request.workOrder?.vendor?.name ?? 'Unassigned'}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <Link href={`/maintenance/${request.id}`} className="text-sm">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </Table>
          </Card>
        </div>
      )}
    </>
  );
}
