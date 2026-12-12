'use server';

import { revalidatePath } from 'next/cache';
import { requireTenantWithLease } from '@/lib/auth/session';
import { createConversation, sendMessage } from '@/lib/domain/messages';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

export async function createConversationAction(form: FormData): Promise<void> {
  const context = await requireTenantWithLease();
  let conversationId = '';

  try {
    const conversation = await createConversation({
      user: context.user,
      ownerUserId: context.ownerUserId,
      owner: { name: context.owner.name, email: context.owner.email },
      participant: { email: context.owner.email, name: context.owner.name, role: 'OWNER' },
      subject: formValue(form, 'subject'),
      body: formValue(form, 'body'),
    });
    conversationId = conversation.id;
  } catch (error) {
    return await fail('/portal/messages', error);
  }

  revalidatePath('/portal/messages');
  return await succeed(`/portal/messages/${conversationId}`, 'Message sent to the owner.');
}

export async function replyMessageAction(form: FormData): Promise<void> {
  const context = await requireTenantWithLease();
  const conversationId = formValue(form, 'conversationId');

  try {
    await sendMessage({ user: context.user, conversationId, body: formValue(form, 'body') });
  } catch (error) {
    return await fail(`/portal/messages/${conversationId}`, error);
  }

  revalidatePath(`/portal/messages/${conversationId}`);
  return await succeed(`/portal/messages/${conversationId}`, 'Reply sent to all participants.');
}
