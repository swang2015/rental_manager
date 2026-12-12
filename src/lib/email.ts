const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const EMAIL_BRAND = 'CasaSettle.com';

function fromAddress(): string {
  const configured = process.env.EMAIL_FROM?.trim();
  if (!configured) return `${EMAIL_BRAND} <onboarding@resend.dev>`;
  const match = configured.match(/<([^>]+)>/);
  const email = (match ? match[1] : configured).trim();
  return `${EMAIL_BRAND} <${email}>`;
}

export type EmailMessage = {
  to: string;
  cc?: string[];
  replyTo?: string;
  headers?: Record<string, string>;
  subject: string;
  text: string;
  html: string;
};

export class EmailDeliveryError extends Error {
  detail?: string;

  constructor(message: string, detail?: string) {
    super(message);
    this.name = 'EmailDeliveryError';
    this.detail = detail;
  }
}

export type EmailDiagnostics = {
  mode: 'resend' | 'console';
  from: string;
  hasApiKey: boolean;
  hasFrom: boolean;
  production: boolean;
};

export function emailDiagnostics(): EmailDiagnostics {
  return {
    mode: emailMode(),
    from: fromAddress(),
    hasApiKey: Boolean(process.env.RESEND_API_KEY?.trim()),
    hasFrom: Boolean(process.env.EMAIL_FROM?.trim()),
    production: process.env.NODE_ENV === 'production',
  };
}

export function emailMode(): 'resend' | 'console' {
  if (process.env.EMAIL_DELIVERY === 'console') return 'console';
  return process.env.RESEND_API_KEY ? 'resend' : 'console';
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  const mode = emailMode();

  if (mode === 'console') {
    if (process.env.NODE_ENV === 'production') {
      throw new EmailDeliveryError(
        'Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM on the server.',
        'EMAIL_DELIVERY=console or RESEND_API_KEY is missing in production.',
      );
    }
    console.info(
      `\n[email:console]\nTo: ${message.to}${
        message.cc?.length ? `\nCc: ${message.cc.join(', ')}` : ''
      }${message.replyTo ? `\nReply-To: ${message.replyTo}` : ''}\nSubject: ${
        message.subject
      }\n\n${message.text}\n`,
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
      from: fromAddress(),
      to: [message.to],
      ...(message.cc && message.cc.length > 0 ? { cc: message.cc } : {}),
      ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      ...(message.headers ? { headers: message.headers } : {}),
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    console.error('[email:resend] failed', response.status, body);
    let detail = '';
    try {
      const parsed = JSON.parse(body) as { message?: unknown };
      if (typeof parsed.message === 'string') detail = parsed.message;
    } catch {
      detail = '';
    }
    throw new EmailDeliveryError(
      'Could not send the email. Check the email delivery settings and try again.',
      `Resend returned ${response.status}${detail ? `: ${detail}` : ''}`,
    );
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
    subject: `${EMAIL_BRAND}: verify your email`,
    text: `Hi ${name},

Confirm your email address to activate your account:

${link}

This link expires in 24 hours. If you did not create an account, you can ignore this email.`,
    html: `<p>Hi ${safeName},</p>
<p>Confirm your email address to activate your account.</p>
<p><a href="${safeLink}" style="display:inline-block;background:#0f172a;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Verify email</a></p>
<p>This link expires in 24 hours. If you did not create an account, you can ignore this email.</p>`,
  };
}

function formatSlot(startsAt: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(startsAt);
}

export function buildAppointmentEmail(input: {
  name: string;
  propertyName: string;
  address: string;
  startsAt: Date;
  manageUrl: string;
  setupUrl?: string;
  rescheduled?: boolean;
}): Omit<EmailMessage, 'to'> {
  const when = formatSlot(input.startsAt);
  const action = input.rescheduled ? 'rescheduled' : 'confirmed';
  const link = escapeHtml(input.manageUrl);
  const setup = input.setupUrl
    ? `<p>Create a password to sign in and manage your viewings: <a href="${escapeHtml(
        input.setupUrl,
      )}">set up your account</a>.</p>`
    : '';

  return {
    subject: `${EMAIL_BRAND}: showing ${action} · ${input.propertyName}`,
    text: `Hi ${input.name},

Your showing is ${action}.

Property: ${input.propertyName}
Address: ${input.address}
When: ${when}

Manage or change this appointment: ${input.manageUrl}
${input.setupUrl ? `\nCreate your password: ${input.setupUrl}\n` : ''}
You can cancel or pick another 30-minute slot from the link above.`,
    html: `<p>Hi ${escapeHtml(input.name)},</p>
<p>Your showing is <strong>${action}</strong>.</p>
<p><strong>${escapeHtml(input.propertyName)}</strong><br>${escapeHtml(input.address)}<br>${escapeHtml(when)}</p>
<p><a href="${link}">Manage or change this appointment</a></p>
${setup}
<p>You can cancel or pick another 30-minute slot from the link above.</p>`,
  };
}

export function buildAppointmentCancelledEmail(input: {
  name: string;
  propertyName: string;
  startsAt: Date;
}): Omit<EmailMessage, 'to'> {
  const when = formatSlot(input.startsAt);
  return {
    subject: `${EMAIL_BRAND}: showing cancelled · ${input.propertyName}`,
    text: `Hi ${input.name},

Your showing at ${input.propertyName} on ${when} has been cancelled.

You can book another time from the property page.`,
    html: `<p>Hi ${escapeHtml(input.name)},</p>
<p>Your showing at <strong>${escapeHtml(input.propertyName)}</strong> on ${escapeHtml(
      when,
    )} has been cancelled.</p>
<p>You can book another time from the property page.</p>`,
  };
}

export function buildEmailChangeEmail(
  name: string,
  newEmail: string,
  link: string,
): Omit<EmailMessage, 'to'> {
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(newEmail);
  const safeLink = escapeHtml(link);

  return {
    subject: `${EMAIL_BRAND}: confirm your new email`,
    text: `Hi ${name},

Confirm that you want to use ${newEmail} for your CasaSettle account:

${link}

Your account email stays the same until you open this link. The link expires in 24 hours. If you did not request this change, you can ignore this email.`,
    html: `<p>Hi ${safeName},</p>
<p>Confirm that you want to use <strong>${safeEmail}</strong> for your CasaSettle account.</p>
<p><a href="${safeLink}" style="display:inline-block;background:#26356f;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Confirm new email</a></p>
<p>Your account email stays the same until you open this link. The link expires in 24 hours. If you did not request this change, you can ignore this email.</p>`,
  };
}

export function buildPasswordResetEmail(name: string, link: string): Omit<EmailMessage, 'to'> {
  const safeName = escapeHtml(name);
  const safeLink = escapeHtml(link);

  return {
    subject: `${EMAIL_BRAND}: reset your password`,
    text: `Hi ${name},

We received a request to reset your CasaSettle password. Choose a new password here:

${link}

This link expires in 60 minutes. If you did not ask for this, you can ignore this email.`,
    html: `<p>Hi ${safeName},</p>
<p>We received a request to reset your CasaSettle password.</p>
<p><a href="${safeLink}" style="display:inline-block;background:#26356f;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Choose a new password</a></p>
<p>This link expires in 60 minutes. If you did not ask for this, you can ignore this email.</p>`,
  };
}

export function buildAccountSetupEmail(name: string, link: string): Omit<EmailMessage, 'to'> {
  const safeLink = escapeHtml(link);
  return {
    subject: `${EMAIL_BRAND}: finish setting up your account`,
    text: `Hi ${name},

Create a password to finish setting up your account:

${link}

This link expires in 24 hours.`,
    html: `<p>Hi ${escapeHtml(name)},</p>
<p>Create a password to finish setting up your account.</p>
<p><a href="${safeLink}">Set up my account</a></p>
<p>This link expires in 24 hours.</p>`,
  };
}

export function buildApplicationDecisionEmail(input: {
  name: string;
  propertyName: string;
  approved: boolean;
  note?: string | null;
}): Omit<EmailMessage, 'to'> {
  const body = input.approved
    ? `Your rental application for ${input.propertyName} was approved. The owner will follow up with next steps.`
    : `Your rental application for ${input.propertyName} was not approved.`;
  const note = input.note ? `\n\nNote from the owner: ${input.note}` : '';

  return {
    subject: `${EMAIL_BRAND}: application ${input.approved ? 'approved' : 'update'} · ${input.propertyName}`,
    text: `Hi ${input.name},\n\n${body}${note}`,
    html: `<p>Hi ${escapeHtml(input.name)},</p><p>${escapeHtml(body)}</p>${
      input.note ? `<p>Note from the owner: ${escapeHtml(input.note)}</p>` : ''
    }`,
  };
}

export function buildThreadEmail(input: {
  subject: string;
  senderName: string;
  body: string;
}): Omit<EmailMessage, 'to' | 'cc'> {
  const subject = `[${EMAIL_BRAND}] ${input.subject}`;
  const body = escapeHtml(input.body).replaceAll('\n', '<br>');
  return {
    subject,
    text: `${input.senderName} wrote:\n\n${input.body}\n\nReply all to keep everyone in the conversation.`,
    html: `<p><strong>${escapeHtml(input.senderName)}</strong> wrote:</p><p>${body}</p><hr><p style="color:#64748b;font-size:12px">Reply all to keep everyone in the conversation.</p>`,
  };
}

const INVITATION_ROLE_LABEL: Record<string, string> = {
  OWNER: 'property owner',
  TENANT: 'tenant',
  VENDOR: 'vendor',
  ADMIN: 'administrator',
  REALTOR: 'realtor',
};

export function buildInvitationEmail(input: {
  role: string;
  link: string;
  invitedBy?: string | null;
}): Omit<EmailMessage, 'to'> {
  const role = INVITATION_ROLE_LABEL[input.role] ?? 'member';
  const safeLink = escapeHtml(input.link);
  return {
    subject: `${EMAIL_BRAND} invitation`,
    text: `${input.invitedBy ? `${input.invitedBy} invited you` : 'You have been invited'} to join as a ${role}.

Accept the invitation:
${input.link}

This link expires in 3 days and only works for this email address.`,
    html: `<p>${input.invitedBy ? `${escapeHtml(input.invitedBy)} invited you` : 'You have been invited'} to join as a <strong>${role}</strong>.</p>
<p><a href="${safeLink}">Accept the invitation</a></p>
<p>This link expires in 3 days and only works for this email address.</p>`,
  };
}
