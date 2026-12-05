'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/session';
import { sendMessage } from '@/lib/domain/messages';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

const TEMPLATES: Record<string, string> = {
  checking: "Thanks for reaching out. We're reviewing this and will get back to you shortly.",
  missing: 'Could you please upload the missing document so we can continue?',
  resolved: 'This has been resolved. Let us know if anything else comes up.',
};

export async function replyAsSupportAction(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const conversationId = formValue(form, 'conversationId');
  const template = TEMPLATES[formValue(form, 'template')] ?? '';
  const note = formValue(form, 'note');
  const body = [template, note].filter(Boolean).join('\n\n');

  try {
    await sendMessage({ user: admin, conversationId, body });
  } catch (error) {
    return await fail(`/admin/messages/${conversationId}`, error);
  }

  revalidatePath(`/admin/messages/${conversationId}`);
  return await succeed(`/admin/messages/${conversationId}`, 'Support reply sent to all participants.');
}
