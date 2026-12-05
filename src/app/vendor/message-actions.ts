'use server';

import { revalidatePath } from 'next/cache';
import { requireVendor } from '@/lib/auth/session';
import {
  createConversation,
  listVendorOwners,
  sendMessage,
} from '@/lib/domain/messages';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

export async function createConversationAction(form: FormData): Promise<void> {
  const context = await requireVendor();
  let conversationId = '';

  try {
    const owners = await listVendorOwners(context.user.id);
    const owner = owners.find((candidate) => candidate.id === formValue(form, 'ownerUserId'));
    if (!owner) throw new Error('Choose an owner you have worked with.');

    const conversation = await createConversation({
      user: context.user,
      ownerUserId: owner.id,
      owner: { name: owner.name, email: owner.email },
      participant: { email: owner.email, name: owner.name, role: 'OWNER' },
      subject: formValue(form, 'subject'),
      body: formValue(form, 'body'),
    });
    conversationId = conversation.id;
  } catch (error) {
    return await fail('/vendor/messages', error);
  }

  revalidatePath('/vendor/messages');
  return await succeed(`/vendor/messages/${conversationId}`, 'Message sent to the owner.');
}

export async function replyMessageAction(form: FormData): Promise<void> {
  const context = await requireVendor();
  const conversationId = formValue(form, 'conversationId');

  try {
    await sendMessage({ user: context.user, conversationId, body: formValue(form, 'body') });
  } catch (error) {
    return await fail(`/vendor/messages/${conversationId}`, error);
  }

  revalidatePath(`/vendor/messages/${conversationId}`);
  return await succeed(`/vendor/messages/${conversationId}`, 'Reply sent to all participants.');
}
