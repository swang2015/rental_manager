import Link from 'next/link';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { listConversationsForUser } from '@/lib/domain/messages';
import { listTenants } from '@/lib/domain/tenants';
import { listVendorsForOwner } from '@/lib/domain/vendors';
import { createConversationAction } from '../message-actions';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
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

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireVerifiedOwner();
  const params = await searchParams;
  const [conversations, tenants, vendors] = await Promise.all([
    listConversationsForUser(context.user),
    listTenants(context.db),
    listVendorsForOwner(context.ownerUserId),
  ]);

  const recipients = [
    ...tenants.map((tenant) => ({ email: tenant.email, name: tenant.name, role: 'TENANT' })),
    ...vendors.map((vendor) => ({
      email: vendor.user.email,
      name: vendor.name,
      role: 'VENDOR',
    })),
  ];

  return (
    <>
      <PageHeader
        title="Messages"
        subtitle="Email threads with tenants, vendors, and RentEase support — everyone stays CC'd."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card title="New conversation" className="mb-6">
        <form action={createConversationAction} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Recipient">
              <select name="participant" required defaultValue="" className={inputClass}>
                <option value="" disabled>
                  Choose a tenant or vendor
                </option>
                {recipients.map((recipient) => (
                  <option
                    key={`${recipient.role}-${recipient.email}`}
                    value={`${recipient.email}|${recipient.name}|${recipient.role}`}
                  >
                    {recipient.name} · {recipient.role.toLowerCase()} · {recipient.email}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Subject">
              <input name="subject" required className={inputClass} />
            </Field>
          </div>
          <Field label="Message">
            <textarea name="body" rows={4} required className={inputClass} />
          </Field>
          <div>
            <SubmitButton className={buttonClass} pendingLabel="Sending…">
              Send to everyone
            </SubmitButton>
          </div>
          <p className="text-xs text-slate-500">
            RentEase support is copied automatically when `SUPPORT_EMAIL` is configured.
          </p>
        </form>
      </Card>

      <Card title="Conversations">
        <Table head={['Subject', 'Owner', 'Participants', 'Last message', '']}>
          {conversations.length === 0 ? (
            <EmptyRow colSpan={5}>No conversations yet.</EmptyRow>
          ) : (
            conversations.map((conversation) => (
              <tr key={conversation.id}>
                <td className="px-2 py-2">
                  <TextLink href={`/messages/${conversation.id}`}>{conversation.subject}</TextLink>
                </td>
                <td className="px-2 py-2 text-slate-600">{conversation.owner.name}</td>
                <td className="px-2 py-2 text-slate-600">
                  {conversation.participants.map((participant) => participant.name).join(', ')}
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {conversation.messages[0]
                    ? `${conversation.messages[0].senderName}: ${conversation.messages[0].body.slice(0, 50)}${
                        conversation.messages[0].body.length > 50 ? '…' : ''
                      }`
                    : '—'}
                </td>
                <td className="px-2 py-2 text-right">
                  <Link href={`/messages/${conversation.id}`} className="text-sm">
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
