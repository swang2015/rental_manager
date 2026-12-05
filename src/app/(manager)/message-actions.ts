'use server';

import { revalidatePath } from 'next/cache';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { createConversation, sendMessage } from '@/lib/domain/messages';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

type Role = 'OWNER' | 'TENANT' | 'VENDOR' | 'ADMIN' | 'REALTOR';

export async function createConversationAction(form: FormData): Promise<void> {
  const context = await requireVerifiedOwner();
  const [email, name, role] = formValue(form, 'participant').split('|');

  let conversationId = '';
  try {
    if (!email || !name) throw new Error('Choose a recipient.');
    const conversation = await createConversation({
      user: context.user,
      ownerUserId: context.ownerUserId,
      owner: { name: context.owner.name, email: context.owner.email },
      participant: { email, name, role: (role || 'TENANT') as Role },
      subject: formValue(form, 'subject'),
      body: formValue(form, 'body'),
    });
    conversationId = conversation.id;
  } catch (error) {
    return await fail('/messages', error);
  }

  revalidatePath('/messages');
  return await succeed(`/messages/${conversationId}`, 'Message sent to everyone in the conversation.');
}

export async function replyMessageAction(form: FormData): Promise<void> {
  const context = await requireVerifiedOwner();
  const conversationId = formValue(form, 'conversationId');

  try {
    await sendMessage({ user: context.user, conversationId, body: formValue(form, 'body') });
  } catch (error) {
    return await fail(`/messages/${conversationId}`, error);
  }

  revalidatePath(`/messages/${conversationId}`);
  return await succeed(`/messages/${conversationId}`, 'Reply sent to all participants.');
}
