import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/session';
import { listConversationsForUser } from '@/lib/domain/messages';
import { searchParam } from '@/lib/actions/helpers';
import { Alert, Card, EmptyRow, PageHeader, Table, TextLink } from '@/components/ui';

export default async function AdminMessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const conversations = await listConversationsForUser(admin);

  return (
    <>
      <PageHeader
        title="Support messages"
        subtitle="Every owner/tenant/vendor thread, with reply templates that CC all participants."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card title={`Conversations (${conversations.length})`}>
        <Table head={['Subject', 'Owner', 'Participants', 'Last message', '']}>
          {conversations.length === 0 ? (
            <EmptyRow colSpan={5}>No conversations yet.</EmptyRow>
          ) : (
            conversations.map((conversation) => (
              <tr key={conversation.id}>
                <td className="px-2 py-2">
                  <TextLink href={`/admin/messages/${conversation.id}`}>
                    {conversation.subject}
                  </TextLink>
                </td>
                <td className="px-2 py-2 text-slate-600">{conversation.owner.name}</td>
                <td className="px-2 py-2 text-slate-600">
                  {conversation.participants.map((participant) => participant.email).join(', ')}
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {conversation.messages[0]?.body.slice(0, 60) ?? '—'}
                </td>
                <td className="px-2 py-2 text-right">
                  <Link href={`/admin/messages/${conversation.id}`} className="text-sm">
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
