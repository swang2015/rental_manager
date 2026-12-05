import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth/session';
import { getConversationForUser } from '@/lib/domain/messages';
import { replyAsSupportAction } from '../../message-actions';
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

export default async function AdminConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const { id } = await params;
  const query = await searchParams;
  const conversation = await getConversationForUser(admin, id);
  if (!conversation) notFound();

  return (
    <>
      <PageHeader
        title={conversation.subject}
        subtitle={conversation.participants.map((participant) => participant.email).join(', ')}
        actions={
          <Link href="/admin/messages" className={secondaryButtonClass}>
            All messages
          </Link>
        }
      />
      <Alert error={searchParam(query, 'error')} ok={searchParam(query, 'ok')} />

      <Card title="Thread" className="mb-6">
        <div className="space-y-4">
          {conversation.messages.map((message) => (
            <div key={message.id} className="rounded-md border border-slate-200 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium">
                  {message.senderName}
                  {message.direction === 'INBOUND' ? (
                    <span className="ml-2 text-xs text-slate-500">via email</span>
                  ) : null}
                </p>
                <p className="text-xs text-slate-500">
                  {message.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
                </p>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{message.body}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Reply as support">
        <form action={replyAsSupportAction} className="grid gap-3">
          <input type="hidden" name="conversationId" value={conversation.id} />
          <Field label="Template">
            <select name="template" defaultValue="checking" className={inputClass}>
              <option value="checking">Reviewing your request</option>
              <option value="missing">Missing document</option>
              <option value="resolved">Resolved</option>
              <option value="">No template</option>
            </select>
          </Field>
          <Field label="Extra note (optional)">
            <textarea name="note" rows={3} className={inputClass} />
          </Field>
          <div>
            <SubmitButton className={buttonClass} pendingLabel="Sending…">
              Reply to all participants
            </SubmitButton>
          </div>
        </form>
      </Card>
    </>
  );
}
