import { createHmac, timingSafeEqual } from 'node:crypto';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

type ReceivedEvent = {
  type: string;
  data?: {
    email_id?: string;
    message_id?: string;
    from?: string;
    to?: string[];
    cc?: string[];
    subject?: string;
  };
};

function verify(raw: string, headers: Headers): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return process.env.NODE_ENV !== 'production';

  const id = headers.get('svix-id');
  const timestamp = headers.get('svix-timestamp');
  const signature = headers.get('svix-signature');
  if (!id || !timestamp || !signature) return false;

  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${raw}`).digest('base64');
  const expectedBuffer = Buffer.from(expected);

  return signature.split(' ').some((part) => {
    const value = part.split(',')[1];
    if (!value) return false;
    const received = Buffer.from(value);
    return (
      received.length === expectedBuffer.length && timingSafeEqual(received, expectedBuffer)
    );
  });
}

function parseAddress(value: string | undefined): { name: string; email: string } {
  if (!value) return { name: 'Unknown sender', email: 'unknown@unknown' };
  const match = value.match(/^(.*)<([^>]+)>$/);
  if (match) {
    return { name: match[1].trim().replace(/^"|"$/g, '') || match[2], email: match[2].toLowerCase() };
  }
  return { name: value, email: value.toLowerCase() };
}

function headerValue(headers: unknown, name: string): string | null {
  if (!headers) return null;
  const wanted = name.toLowerCase();
  if (Array.isArray(headers)) {
    for (const entry of headers) {
      if (
        entry &&
        typeof entry === 'object' &&
        String((entry as { name?: string }).name).toLowerCase() === wanted
      ) {
        return String((entry as { value?: string }).value ?? '') || null;
      }
    }
    return null;
  }
  if (typeof headers === 'object') {
    for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
      if (key.toLowerCase() === wanted) return String(value);
    }
  }
  return null;
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!verify(raw, request.headers)) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let event: ReceivedEvent;
  try {
    event = JSON.parse(raw) as ReceivedEvent;
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (event.type !== 'email.received' || !event.data?.email_id) {
    return Response.json({ ok: true });
  }

  const data = event.data;
  const response = await fetch(`https://api.resend.com/emails/receiving/${data.email_id}`, {
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
  });
  if (!response.ok) {
    return Response.json({ error: 'Could not load the received email' }, { status: 502 });
  }

  const payload = (await response.json()) as {
    data?: { text?: string; html?: string; headers?: unknown };
    text?: string;
    html?: string;
    headers?: unknown;
  };
  const email = payload.data ?? payload;
  const headers = email.headers ?? {};
  const inReplyTo = headerValue(headers, 'in-reply-to');
  const references = headerValue(headers, 'references');

  const recipients = [...(data.to ?? []), ...(data.cc ?? [])];
  const tokenMatch = recipients
    .map((address) => address.match(/reply\+([A-Za-z0-9_-]+)@/))
    .find(Boolean);

  let conversation = tokenMatch
    ? await prisma.conversation.findUnique({ where: { replyToken: tokenMatch[1] } })
    : null;

  if (!conversation) {
    const referenceIds = `${inReplyTo ?? ''} ${references ?? ''}`.match(/<[^>]+>/g) ?? [];
    if (referenceIds.length > 0) {
      const matched = await prisma.message.findFirst({
        where: { externalId: { in: referenceIds } },
        select: { conversationId: true },
      });
      if (matched) {
        conversation = await prisma.conversation.findUnique({
          where: { id: matched.conversationId },
        });
      }
    }
  }

  if (!conversation) {
    return Response.json({ ok: true, skipped: 'no matching conversation' });
  }

  const sender = parseAddress(data.from);
  const body =
    email.text?.trim() ||
    (email.html ? stripHtml(email.html) : '') ||
    '(This reply had no text body.)';

  try {
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderEmail: sender.email,
        senderName: sender.name,
        direction: 'INBOUND',
        externalId: data.message_id ?? null,
        inReplyTo,
        references,
        body,
      },
    });
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      return Response.json({ ok: true, duplicate: true });
    }
    throw error;
  }

  return Response.json({ ok: true });
}
