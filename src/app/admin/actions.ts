'use server';

import type { UserRoleType } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { createInvitation, invitationPath } from '@/lib/auth/invitations';
import { appUrl } from '@/lib/auth/verification';
import { buildInvitationEmail, EmailDeliveryError, sendEmail } from '@/lib/email';
import { requireAdmin, setActiveOwnerCookie } from '@/lib/auth/session';
import { archiveVendor, updateVendor } from '@/lib/domain/vendors';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ROLES: UserRoleType[] = ['OWNER', 'VENDOR', 'ADMIN', 'REALTOR'];

export async function sendTestEmailAction(): Promise<void> {
  const user = await requireAdmin();

  try {
    await sendEmail({
      to: user.email,
      subject: 'CasaSettle test email',
      text: 'CasaSettle email delivery is working.',
      html: '<p>CasaSettle email delivery is working.</p>',
    });
  } catch (error) {
    if (error instanceof EmailDeliveryError) {
      return await fail('/admin', new Error(error.detail ?? error.message));
    }
    return await fail('/admin', error);
  }

  return await succeed('/admin', `Test email sent to ${user.email}.`);
}

export async function updateUserRolesAction(form: FormData): Promise<void> {
  await requireAdmin();
  const userId = formValue(form, 'userId');
  const roles = form
    .getAll('roles')
    .filter((value): value is UserRoleType => typeof value === 'string')
    .filter((value): value is UserRoleType => ROLES.includes(value));

  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('Account not found.');
    if (user.isSuperAdmin) throw new Error('The superadmin account cannot be changed.');

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          requestedRole: null,
          status:
            user.status === 'DISABLED' ? 'DISABLED' : user.emailVerifiedAt ? 'ACTIVE' : 'PENDING',
        },
      }),
      prisma.userRole.deleteMany({
        where: { userId, role: { notIn: roles } },
      }),
      ...roles.map((role) =>
        prisma.userRole.upsert({
          where: { userId_role: { userId, role } },
          create: { userId, role },
          update: {},
        }),
      ),
    ]);

    if (roles.includes('VENDOR')) {
      await prisma.vendor.upsert({
        where: { userId },
        create: { userId, name: user.name, phone: user.phone },
        update: { status: 'ACTIVE' },
      });
    } else {
      await prisma.vendor.updateMany({
        where: { userId, status: 'ACTIVE' },
        data: { status: 'ARCHIVED' },
      });
    }
  } catch (error) {
    return await fail('/admin', error);
  }

  revalidatePath('/admin');
  return await succeed('/admin', 'Account roles updated.');
}

export async function inviteUserAction(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const email = formValue(form, 'email').toLowerCase();
  const role = formValue(form, 'role') as UserRoleType;

  try {
    if (!EMAIL_PATTERN.test(email)) throw new Error('Enter a valid email address.');
    if (!ROLES.includes(role)) throw new Error('Choose a role.');

    const existing = await prisma.user.findUnique({
      where: { email },
      include: { roles: true },
    });
    if (existing?.roles.some((entry) => entry.role === role)) {
      throw new Error('That email already has this role.');
    }

    const { token } = await createInvitation({
      email,
      role,
      invitedByUserId: admin.id,
    });
    const link = `${await appUrl()}${invitationPath(token)}`;
    await sendEmail({
      to: email,
      ...buildInvitationEmail({ role, link, invitedBy: admin.name }),
    });
  } catch (error) {
    return await fail('/admin', error);
  }

  revalidatePath('/admin');
  return await succeed('/admin', `Invitation email sent to ${email}.`);
}

export async function enterOwnerAction(form: FormData): Promise<void> {
  await requireAdmin();
  const ownerUserId = formValue(form, 'ownerUserId');
  const owner = await prisma.user.findFirst({
    where: { id: ownerUserId, roles: { some: { role: 'OWNER' } } },
  });
  if (!owner) return await fail('/admin', new Error('Owner not found.'));

  await setActiveOwnerCookie(owner.id);
  redirect('/dashboard');
}

export async function inviteVendorAction(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const email = formValue(form, 'email').toLowerCase();

  let invite: string | undefined;
  try {
    if (!EMAIL_PATTERN.test(email)) throw new Error('Enter a valid email address.');
    const { token } = await createInvitation({
      email,
      role: 'VENDOR',
      invitedByUserId: admin.id,
    });
    invite = invitationPath(token);
  } catch (error) {
    return await fail('/admin', error);
  }

  revalidatePath('/admin');
  return await succeed('/admin', 'Vendor invitation ready. Share the link below.', { invite });
}

export async function updateVendorAction(form: FormData): Promise<void> {
  await requireAdmin();
  const vendorId = formValue(form, 'vendorId');
  try {
    await updateVendor(vendorId, {
      name: formValue(form, 'name'),
      company: formValue(form, 'company') || null,
      trade: formValue(form, 'trade') || null,
      phone: formValue(form, 'phone') || null,
    });
  } catch (error) {
    return await fail('/admin', error);
  }

  revalidatePath('/admin');
  return await succeed('/admin', 'Vendor updated.');
}

export async function archiveVendorAction(form: FormData): Promise<void> {
  await requireAdmin();
  const vendorId = formValue(form, 'vendorId');
  try {
    await archiveVendor(vendorId);
  } catch (error) {
    return await fail('/admin', error);
  }

  revalidatePath('/admin');
  return await succeed('/admin', 'Vendor archived.');
}

export async function setUserStatusAction(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = formValue(form, 'userId');
  const requested = formValue(form, 'status');
  const disable = requested === 'DISABLED';

  try {
    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new Error('Account not found.');
    if (target.isSuperAdmin) throw new Error('The superadmin account cannot be disabled.');
    if (target.id === admin.id) throw new Error('You cannot disable your own account.');

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          status: disable ? 'DISABLED' : target.emailVerifiedAt ? 'ACTIVE' : 'PENDING',
        },
      }),
      ...(disable ? [prisma.session.deleteMany({ where: { userId } })] : []),
    ]);
  } catch (error) {
    return await fail('/admin', error);
  }

  revalidatePath('/admin');
  return await succeed('/admin', disable ? 'Account deactivated.' : 'Account reactivated.');
}

export async function verifyPropertyAction(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const propertyId = formValue(form, 'propertyId');

  try {
    const result = await prisma.property.updateMany({
      where: { id: propertyId, archivedAt: null },
      data: {
        verification: 'VERIFIED',
        verifiedAt: new Date(),
        verifiedByUserId: admin.id,
        rejectionReason: null,
      },
    });
    if (result.count === 0) throw new Error('Property not found.');
  } catch (error) {
    return await fail('/admin', error);
  }

  revalidatePath('/admin');
  return await succeed('/admin', 'Property verified.');
}

export async function rejectPropertyAction(form: FormData): Promise<void> {
  await requireAdmin();
  const propertyId = formValue(form, 'propertyId');
  const reason = formValue(form, 'reason');

  try {
    if (reason.length === 0) throw new Error('Add a rejection reason.');
    const result = await prisma.property.updateMany({
      where: { id: propertyId, archivedAt: null },
      data: {
        verification: 'REJECTED',
        rejectionReason: reason,
        published: false,
      },
    });
    if (result.count === 0) throw new Error('Property not found.');
  } catch (error) {
    return await fail('/admin', error);
  }

  revalidatePath('/admin');
  return await succeed('/admin', 'Property rejected. The owner can edit and resubmit.');
}

export async function deleteInvitationAction(form: FormData): Promise<void> {
  await requireAdmin();
  const invitationId = formValue(form, 'invitationId');

  try {
    const result = await prisma.invitation.deleteMany({
      where: { id: invitationId, acceptedAt: null },
    });
    if (result.count === 0) throw new Error('Invitation not found or already accepted.');
  } catch (error) {
    return await fail('/admin', error);
  }

  revalidatePath('/admin');
  return await succeed('/admin', 'Invitation deleted.');
}
