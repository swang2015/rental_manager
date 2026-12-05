import { randomBytes } from 'node:crypto';
import type { SessionUser } from '@/lib/auth/session';
import { prisma } from '@/lib/db';
import { buildThreadEmail, sendEmail } from '@/lib/email';
import { assertCondition, assertFound } from '@/lib/domain/errors';

function isPlatformAdmin(user: SessionUser): boolean {
  return user.isSuperAdmin || user.roles.some((role) => role.role === 'ADMIN');
}

function supportParticipant() {
  const email = process.env.SUPPORT_EMAIL?.trim().toLowerCase();
  if (!email) return null;
  return { email, name: process.env.SUPPORT_NAME?.trim() || 'CasaSettle.com Support', role: 'ADMIN' as const };
}

export async function listConversationsForUser(user: SessionUser) {
  return prisma.conversation.findMany({
    where: isPlatformAdmin(user)
      ? {}
      : {
          OR: [
            { ownerUserId: user.id },
            { participants: { some: { email: user.email.toLowerCase() } } },
          ],
        },
    include: {
      owner: { select: { name: true, email: true } },
      participants: true,
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });
}

export async function getConversationForUser(user: SessionUser, conversationId: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      owner: { select: { name: true, email: true } },
      participants: { orderBy: { name: 'asc' } },
      messages: {
        include: { sender: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!conversation) return null;
  const allowed =
    isPlatformAdmin(user) ||
    conversation.ownerUserId === user.id ||
    conversation.participants.some(
      (participant) => participant.email.toLowerCase() === user.email.toLowerCase(),
    );
  return allowed ? conversation : null;
}

async function deliver(input: {
  subject: string;
  senderName: string;
  senderEmail: string;
  body: string;
  participants: { email: string; name: string }[];
  replyToken: string;
  lastExternalId?: string | null;
  lastReferences?: string | null;
}) {
  const recipients = new Map<string, { email: string; name: string }>();
  for (const participant of input.participants) {
    recipients.set(participant.email.toLowerCase(), {
      email: participant.email.toLowerCase(),
      name: participant.name,
    });
  }
  const others = Array.from(recipients.values()).filter(
    (participant) => participant.email !== input.senderEmail.toLowerCase(),
  );
  if (others.length === 0) return;

  const [primary, ...cc] = others;
  const inboxDomain = process.env.INBOUND_DOMAIN?.trim();
  const replyTo = inboxDomain ? `reply+${input.replyToken}@${inboxDomain}` : undefined;
  const headers = input.lastExternalId
    ? {
        'In-Reply-To': input.lastExternalId,
        References: [input.lastReferences, input.lastExternalId].filter(Boolean).join(' '),
      }
    : undefined;

  await sendEmail({
    to: primary.email,
    cc: cc.map((participant) => participant.email),
    replyTo,
    headers,
    ...buildThreadEmail({
      subject: input.subject,
      senderName: input.senderName,
      body: input.body,
    }),
  });
}

export async function createConversation(input: {
  user: SessionUser;
  ownerUserId: string;
  owner: { name: string; email: string };
  participant: { email: string; name: string; role?: 'OWNER' | 'TENANT' | 'VENDOR' | 'ADMIN' | 'REALTOR' };
  subject: string;
  body: string;
}) {
  assertCondition(input.subject.trim().length > 0, 'Add a subject.');
  assertCondition(input.body.trim().length > 0, 'Write a message.');
  assertCondition(
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.participant.email),
    'Enter a valid recipient email.',
  );

  const participants = new Map<
    string,
    { email: string; name: string; role?: 'OWNER' | 'TENANT' | 'VENDOR' | 'ADMIN' | 'REALTOR' }
  >();
  const add = (email: string, name: string, role?: 'OWNER' | 'TENANT' | 'VENDOR' | 'ADMIN' | 'REALTOR') => {
    participants.set(email.toLowerCase(), { email: email.toLowerCase(), name, role });
  };

  add(input.owner.email, input.owner.name, 'OWNER');
  add(input.user.email, input.user.name);
  add(input.participant.email, input.participant.name, input.participant.role);
  const support = supportParticipant();
  if (support) add(support.email, support.name, 'ADMIN');

  const conversation = await prisma.conversation.create({
    data: {
      ownerUserId: input.ownerUserId,
      subject: input.subject.trim(),
      replyToken: randomBytes(16).toString('base64url'),
      createdByUserId: input.user.id,
      participants: {
        create: Array.from(participants.values()).map((participant) => ({
          email: participant.email,
          name: participant.name,
          role: participant.role,
        })),
      },
      messages: {
        create: {
          senderUserId: input.user.id,
          senderEmail: input.user.email,
          senderName: input.user.name,
          body: input.body.trim(),
        },
      },
    },
    include: { participants: true },
  });

  await deliver({
    subject: input.subject.trim(),
    senderName: input.user.name,
    senderEmail: input.user.email,
    body: input.body.trim(),
    participants: conversation.participants,
    replyToken: conversation.replyToken,
  });

  return conversation;
}

export async function sendMessage(input: {
  user: SessionUser;
  conversationId: string;
  body: string;
}) {
  const conversation = assertFound(
    await getConversationForUser(input.user, input.conversationId),
    'Conversation not found.',
  );
  assertCondition(input.body.trim().length > 0, 'Write a message.');

  await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderUserId: input.user.id,
        senderEmail: input.user.email,
        senderName: input.user.name,
        body: input.body.trim(),
      },
    }),
    prisma.conversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    }),
  ]);

  const lastInbound = [...conversation.messages].reverse().find((message) => message.externalId);

  await deliver({
    subject: conversation.subject,
    senderName: input.user.name,
    senderEmail: input.user.email,
    body: input.body.trim(),
    participants: conversation.participants,
    replyToken: conversation.replyToken,
    lastExternalId: lastInbound?.externalId ?? null,
    lastReferences: lastInbound?.references ?? null,
  });
}

/** Owners a vendor has worked with, for starting a conversation. */
export async function listVendorOwners(vendorUserId: string) {
  const workOrders = await prisma.workOrder.findMany({
    where: { vendor: { userId: vendorUserId } },
    select: {
      request: {
        select: {
          property: { select: { owner: { select: { id: true, name: true, email: true } } } },
        },
      },
    },
  });

  const owners = new Map<string, { id: string; name: string; email: string }>();
  for (const order of workOrders) {
    const owner = order.request.property.owner;
    owners.set(owner.id, owner);
  }
  return Array.from(owners.values()).sort((a, b) => a.name.localeCompare(b.name));
}
