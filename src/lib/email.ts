const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export function emailMode(): 'resend' | 'console' {
  if (process.env.EMAIL_DELIVERY === 'console') return 'console';
  return process.env.RESEND_API_KEY ? 'resend' : 'console';
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  const mode = emailMode();

  if (mode === 'console') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM on the server.',
      );
    }
    console.info(
      `\n[email:console]\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`,
    );
    return;
  }

  const response = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? 'RentEase <onboarding@resend.dev>',
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    console.error('[email:resend] failed', response.status, body);
    throw new Error('Could not send the verification email. Try again in a moment.');
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function buildVerificationEmail(name: string, link: string): Omit<EmailMessage, 'to'> {
  const safeName = escapeHtml(name);
  const safeLink = escapeHtml(link);

  return {
    subject: 'Verify your RentEase email',
    text: `Hi ${name},

Confirm your email address to activate your RentEase account:

${link}

This link expires in 24 hours. If you did not create an account, you can ignore this email.`,
    html: `<p>Hi ${safeName},</p>
<p>Confirm your email address to activate your RentEase account.</p>
<p><a href="${safeLink}" style="display:inline-block;background:#0f172a;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Verify email</a></p>
<p>This link expires in 24 hours. If you did not create an account, you can ignore this email.</p>`,
  };
}
