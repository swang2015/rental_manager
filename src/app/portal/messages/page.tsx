import Link from 'next/link';
import { requireTenantWithLease } from '@/lib/auth/session';
import { listConversationsForUser } from '@/lib/domain/messages';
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

export default async function PortalMessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireTenantWithLease();
  const params = await searchParams;
  const conversations = await listConversationsForUser(context.user);

  return (
    <>
      <PageHeader
        title="Messages"
        subtitle={`Email threads with ${context.owner.name} and support.`}
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card title="Message the owner" className="mb-6">
        <form action={createConversationAction} className="grid gap-4">
          <Field label="Subject">
            <input name="subject" required className={inputClass} />
          </Field>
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
                  <TextLink href={`/portal/messages/${conversation.id}`}>
                    {conversation.subject}
                  </TextLink>
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {conversation.messages[0]?.body.slice(0, 60) ?? '—'}
                </td>
                <td className="px-2 py-2 text-right">
                  <Link href={`/portal/messages/${conversation.id}`} className="text-sm">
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
