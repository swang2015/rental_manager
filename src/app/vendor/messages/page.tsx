import Link from 'next/link';
import { requireVendor } from '@/lib/auth/session';
import { listConversationsForUser, listVendorOwners } from '@/lib/domain/messages';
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

export default async function VendorMessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireVendor();
  const params = await searchParams;
  const [conversations, owners] = await Promise.all([
    listConversationsForUser(context.user),
    listVendorOwners(context.user.id),
  ]);

  return (
    <>
      <PageHeader
        title="Messages"
        subtitle="Email threads with the owners you work for; support is copied automatically."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card title="Message an owner" className="mb-6">
        <form action={createConversationAction} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Owner">
              <select name="ownerUserId" required defaultValue="" className={inputClass}>
                <option value="" disabled>
                  Choose an owner
                </option>
                {owners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.name} · {owner.email}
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
              Send message
            </SubmitButton>
          </div>
        </form>
      </Card>

      <Card title="Conversations">
        <Table head={['Subject', 'Last message', '']}>
          {conversations.length === 0 ? (
            <EmptyRow colSpan={3}>No conversations yet.</EmptyRow>
          ) : (
            conversations.map((conversation) => (
              <tr key={conversation.id}>
                <td className="px-2 py-2">
                  <TextLink href={`/vendor/messages/${conversation.id}`}>
                    {conversation.subject}
                  </TextLink>
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {conversation.messages[0]?.body.slice(0, 60) ?? '—'}
                </td>
                <td className="px-2 py-2 text-right">
                  <Link href={`/vendor/messages/${conversation.id}`} className="text-sm">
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
