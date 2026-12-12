import { prisma } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/session';
import {
  archiveVendorAction,
  enterOwnerAction,
  inviteUserAction,
  deleteInvitationAction,
  inviteVendorAction,
  rejectPropertyAction,
  sendTestEmailAction,
  setUserStatusAction,
  updateUserRolesAction,
  verifyPropertyAction,
  updateVendorAction,
} from './actions';
import { listPendingVendorInvitations, listVendors } from '@/lib/domain/vendors';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
  Badge,
  Card,
  EmptyRow,
  Field,
  PageHeader,
  Table,
  buttonClass,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';
import { ROLE_LABEL } from '@/lib/labels';
import { emailDiagnostics } from '@/lib/email';

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const invite = searchParam(params, 'invite');
  const email = emailDiagnostics();

  const [accounts, owners, pendingInvitations, vendors, vendorInvitations, pendingProperties] =
    await Promise.all([
      prisma.user.findMany({
        include: { roles: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.findMany({
        where: { roles: { some: { role: 'OWNER' } }, status: 'ACTIVE' },
        include: {
          _count: { select: { properties: true, tenantDirectory: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.invitation.findMany({
        where: { acceptedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        include: { invitedBy: true },
      }),
      listVendors(),
      listPendingVendorInvitations(),
      prisma.property.findMany({
        where: { verification: 'PENDING', archivedAt: null, type: 'RENTAL' },
        include: { owner: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

  return (
    <>
      <PageHeader
        title="Platform administration"
        subtitle="View registered accounts, change roles, invite owners, and open any owner's workspace."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />
      {invite ? (
        <p className="mb-4 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
          Share this invitation link: <code>{invite}</code>
        </p>
      ) : null}

      <Card title="Email delivery" className="mb-6">
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
          <Badge tone={email.mode === 'resend' ? 'green' : 'amber'}>{email.mode}</Badge>
          <span>
            From: <code className="text-xs">{email.from}</code>
          </span>
          <span>RESEND_API_KEY: {email.hasApiKey ? 'set' : 'missing'}</span>
          <span>EMAIL_FROM: {email.hasFrom ? 'set' : 'missing'}</span>
        </div>
        {email.mode === 'console' && email.production ? (
          <p className="mt-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            Production is running in console email mode, so verification, invitation, password
            reset, and showing emails are not delivered. Set RESEND_API_KEY and EMAIL_FROM.
          </p>
        ) : null}
        {email.mode === 'resend' && !email.hasFrom ? (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            EMAIL_FROM is missing. Resend's onboarding sender can only deliver to the account
            owner&apos;s own address; set a sender on a verified domain.
          </p>
        ) : null}
        <form action={sendTestEmailAction} className="mt-4">
          <SubmitButton className={secondaryButtonClass} pendingLabel="Sending…">
            Send test email
          </SubmitButton>
        </form>
        <p className="mt-2 text-xs text-slate-500">
          Sends to the signed-in admin address and reports the Resend error if delivery fails.
        </p>
      </Card>

      <Card title={`Property verification (${pendingProperties.length})`} className="mb-6">
        <Table head={['Property', 'Owner', 'Type', 'Submitted', 'Actions']}>
          {pendingProperties.length === 0 ? (
            <EmptyRow colSpan={5}>No properties are waiting for verification.</EmptyRow>
          ) : (
            pendingProperties.map((property) => (
              <tr key={property.id}>
                <td className="px-2 py-2">
                  <p className="font-medium">{property.name}</p>
                  <p className="text-xs text-slate-500">
                    {property.addressLine1}, {property.city}
                  </p>
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {property.owner.name}
                  <span className="block text-xs">{property.owner.email}</span>
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {property.type === 'RESIDENCE' ? 'Self-occupied' : 'Rental'}
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {property.createdAt.toISOString().slice(0, 10)}
                </td>
                <td className="px-2 py-2">
                  <div className="flex flex-wrap items-end gap-2">
                    <form action={verifyPropertyAction}>
                      <input type="hidden" name="propertyId" value={property.id} />
                      <SubmitButton className={buttonClass}>Verify</SubmitButton>
                    </form>
                    <form action={rejectPropertyAction} className="flex items-end gap-2">
                      <input type="hidden" name="propertyId" value={property.id} />
                      <input
                        name="reason"
                        required
                        placeholder="Rejection reason"
                        className={inputClass}
                      />
                      <SubmitButton className="text-sm text-rose-700 underline">
                        Reject
                      </SubmitButton>
                    </form>
                  </div>
                </td>
              </tr>
            ))
          )}
        </Table>
      </Card>

      <Card title={`Registered accounts (${accounts.length})`} className="mb-6">
        <Table head={['Name', 'Email', 'Extra roles', 'Registered', 'Set roles']}>
          {accounts.length === 0 ? (
            <EmptyRow colSpan={5}>No accounts yet.</EmptyRow>
          ) : (
            accounts.map((account) => (
              <tr key={account.id}>
                <td className="px-2 py-2 font-medium">
                  {account.name}
                  {account.status !== 'ACTIVE' ? (
                    <span className="ml-2 text-xs text-slate-500">
                      ({account.status.toLowerCase()})
                    </span>
                  ) : null}
                </td>
                <td className="px-2 py-2 text-slate-600">{account.email}</td>
                <td className="px-2 py-2">
                  {account.isSuperAdmin ? (
                    <Badge tone="blue">Superadmin</Badge>
                  ) : account.roles.some((entry) => entry.role !== 'TENANT') ? (
                    <span className="flex flex-wrap gap-1">
                      {account.roles
                        .filter((role) => role.role !== 'TENANT')
                        .map((role) => (
                          <Badge key={role.id} tone="gray">
                            {ROLE_LABEL[role.role]}
                          </Badge>
                        ))}
                    </span>
                  ) : (
                    <Badge tone="gray">Standard user</Badge>
                  )}
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {account.createdAt.toISOString().slice(0, 10)}
                </td>
                <td className="px-2 py-2">
                  {account.isSuperAdmin ? (
                    <span className="text-xs text-slate-500">Protected</span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <form
                        action={updateUserRolesAction}
                        className="flex flex-wrap items-center gap-3"
                      >
                        <input type="hidden" name="userId" value={account.id} />
                        {(['OWNER', 'VENDOR', 'REALTOR', 'ADMIN'] as const).map((role) => (
                          <label key={role} className="flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              name="roles"
                              value={role}
                              defaultChecked={account.roles.some((entry) => entry.role === role)}
                            />
                            {ROLE_LABEL[role]}
                          </label>
                        ))}
                        <SubmitButton className={buttonClass}>Save</SubmitButton>
                      </form>
                      <form action={setUserStatusAction}>
                        <input type="hidden" name="userId" value={account.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={account.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED'}
                        />
                        <SubmitButton
                          className={
                            account.status === 'DISABLED'
                              ? 'text-xs text-slate-700 underline'
                              : 'text-xs text-rose-700 underline'
                          }
                          confirm={
                            account.status === 'DISABLED'
                              ? 'Reactivate this account?'
                              : 'Deactivate this account? They will be signed out and cannot sign in until reactivated.'
                          }
                        >
                          {account.status === 'DISABLED' ? 'Reactivate' : 'Deactivate'}
                        </SubmitButton>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))
          )}
        </Table>
        <p className="mt-3 text-xs text-slate-500">
          Every account is a standard user: they can browse rentals, apply, and use the tenant
          portal once they have an active lease. The checkboxes add extra workspaces; leave all
          unchecked for a standard user.
        </p>
      </Card>

      <Card title="Invite user" className="mb-6">
        <form action={inviteUserAction} className="flex flex-wrap items-end gap-3">
          <Field label="User email" className="min-w-64 flex-1">
            <input
              name="email"
              type="email"
              required
              placeholder="user@example.com"
              className={inputClass}
            />
          </Field>
          <Field label="Role" className="w-44">
            <select name="role" defaultValue="OWNER" className={inputClass}>
              <option value="OWNER">Owner</option>
              <option value="VENDOR">Vendor</option>
              <option value="REALTOR">Realtor</option>
              <option value="ADMIN">Admin</option>
            </select>
          </Field>
          <SubmitButton className={buttonClass} pendingLabel="Sending…">
            Send invitation
          </SubmitButton>
        </form>
        <p className="mt-3 text-xs text-slate-500">
          The invitation is emailed to the user and expires after 3 days.
        </p>
        {pendingInvitations.length > 0 ? (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="mb-2 text-sm font-medium text-slate-700">Pending invitations</p>
            <ul className="space-y-1 text-sm text-slate-600">
              {pendingInvitations.map((invitation) => (
                <li key={invitation.id} className="flex flex-wrap items-center gap-2">
                  <span>
                    {invitation.email} · {ROLE_LABEL[invitation.role]} · expires{' '}
                    {invitation.expiresAt.toISOString().slice(0, 10)} · invited by{' '}
                    {invitation.invitedBy.name}
                  </span>
                  <form action={deleteInvitationAction}>
                    <input type="hidden" name="invitationId" value={invitation.id} />
                    <SubmitButton className="text-xs text-rose-700 underline">Delete</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      <Card title={`Owners (${owners.length})`}>
        {owners.length === 0 ? (
          <p className="text-sm text-slate-600">
            No owners yet. Invite one above, or approve an owner application.
          </p>
        ) : (
          <div className="space-y-4">
            {owners.map((owner) => (
              <div
                key={owner.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-200 px-4 py-3"
              >
                <div>
                  <p className="font-medium">{owner.name}</p>
                  <p className="text-sm text-slate-600">
                    {owner.email} · {owner.timezone}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {owner._count.properties} propert
                    {owner._count.properties === 1 ? 'y' : 'ies'} · {owner._count.tenantDirectory}{' '}
                    tenant
                    {owner._count.tenantDirectory === 1 ? '' : 's'}
                  </p>
                </div>
                <form action={enterOwnerAction}>
                  <input type="hidden" name="ownerUserId" value={owner.id} />
                  <SubmitButton className={secondaryButtonClass}>Open workspace</SubmitButton>
                </form>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title={`Vendor directory (${vendors.length})`} className="mt-6">
        <p className="mb-3 text-sm text-slate-600">
          Vendors are shared across all owners. Approve vendor applications above, or invite one
          here. Owners can pick anyone from this list; matching is based on the trade field.
        </p>
        <form action={inviteVendorAction} className="flex flex-wrap items-end gap-3">
          <Field label="Vendor email" className="min-w-64 flex-1">
            <input
              name="email"
              type="email"
              required
              placeholder="vendor@example.com"
              className={inputClass}
            />
          </Field>
          <SubmitButton className={buttonClass} pendingLabel="Creating…">
            Invite vendor
          </SubmitButton>
        </form>

        {vendorInvitations.length > 0 ? (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="mb-2 text-sm font-medium text-slate-700">Pending vendor invitations</p>
            <ul className="space-y-1 text-sm text-slate-600">
              {vendorInvitations.map((invitation) => (
                <li key={invitation.id}>
                  {invitation.email} · expires {invitation.expiresAt.toISOString().slice(0, 10)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 space-y-3">
          {vendors.length === 0 ? (
            <p className="text-sm text-slate-600">No vendors yet.</p>
          ) : (
            vendors.map((vendor) => (
              <div key={vendor.id} className="rounded-md border border-slate-200 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      {vendor.name}
                      {vendor.company ? ` · ${vendor.company}` : ''}
                    </p>
                    <p className="text-sm text-slate-600">
                      {vendor.user.email} · {vendor.trade ?? 'No trade set'} ·{' '}
                      {vendor._count.workOrders} work order
                      {vendor._count.workOrders === 1 ? '' : 's'}
                    </p>
                  </div>
                  <form action={archiveVendorAction}>
                    <input type="hidden" name="vendorId" value={vendor.id} />
                    <SubmitButton
                      className="text-sm text-rose-700 underline"
                      confirm="Archive this vendor? Close open work orders first."
                    >
                      Archive
                    </SubmitButton>
                  </form>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-slate-700">Edit</summary>
                  <form action={updateVendorAction} className="mt-2 grid gap-2 sm:grid-cols-2">
                    <input type="hidden" name="vendorId" value={vendor.id} />
                    <input name="name" defaultValue={vendor.name} required className={inputClass} />
                    <input
                      name="company"
                      defaultValue={vendor.company ?? ''}
                      placeholder="Company"
                      className={inputClass}
                    />
                    <input
                      name="trade"
                      defaultValue={vendor.trade ?? ''}
                      placeholder="Trade (Plumbing, HVAC…)"
                      className={inputClass}
                    />
                    <input
                      name="phone"
                      defaultValue={vendor.phone ?? ''}
                      placeholder="Phone"
                      className={inputClass}
                    />
                    <div className="sm:col-span-2">
                      <SubmitButton className={secondaryButtonClass}>Save vendor</SubmitButton>
                    </div>
                  </form>
                </details>
              </div>
            ))
          )}
        </div>
      </Card>
    </>
  );
}
