import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { getConversationForUser } from '@/lib/domain/messages';
import { replyMessageAction } from '../../message-actions';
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

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireVerifiedOwner();
  const { id } = await params;
  const query = await searchParams;
  const conversation = await getConversationForUser(context.user, id);
  if (!conversation) notFound();

  return (
    <>
      <PageHeader
        title={conversation.subject}
        subtitle={`${conversation.owner.name} · ${conversation.participants
          .map((participant) => participant.email)
          .join(', ')}`}
        actions={
          <Link href="/messages" className={secondaryButtonClass}>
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

      <Card title="Reply to everyone">
        <form action={replyMessageAction} className="grid gap-3">
          <input type="hidden" name="conversationId" value={conversation.id} />
          <Field label="Message">
            <textarea name="body" rows={4} required className={inputClass} />
          </Field>
          <div>
            <SubmitButton className={buttonClass} pendingLabel="Sending…">
              Reply to all participants
            </SubmitButton>
          </div>
          <p className="text-xs text-slate-500">
            Replies are emailed to every participant; use Reply All in your email client to keep
            the same people in the thread.
          </p>
        </form>
      </Card>
    </>
  );
}
