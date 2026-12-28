import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireDoctor } from '@/lib/auth/session';
import { toIndianE164 } from '@/lib/auth/phone';

const FIELDS = { id: true, name: true, phoneNumber: true, role: true } as const;
const ROLES = ['RECEPTIONIST', 'CHEMIST'];

/** Everyone who can sign in at reception or the chemist counter. Doctor only. */
export async function GET(req: NextRequest) {
  return handle('Staff GET', async () => {
    await requireDoctor(req);
    const staff = await prisma.user.findMany({ where: { role: { in: ROLES } }, select: FIELDS, orderBy: { name: 'asc' } });
    return NextResponse.json({ staff });
  });
}

/** Gives a mobile number access to reception or the chemist counter. They still sign in with an SMS code. */
export async function POST(req: NextRequest) {
  return handle('Staff POST', async () => {
    await requireDoctor(req);
    const body = await readJson(req);
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const phoneNumber = toIndianE164(String(body.phone ?? ''));
    const role = body.role ?? 'RECEPTIONIST';
    if (!ROLES.includes(role)) throw new ApiError('Choose reception or chemist.');
    if (!name) throw new ApiError('Enter their name.');
    if (!phoneNumber) throw new ApiError('Enter a valid 10-digit mobile number.');

    const existing = await prisma.user.findUnique({
      where: { phoneNumber },
      include: { _count: { select: { appointments: true, bookingRequests: { where: { status: 'OPEN', heldUntil: { gt: new Date() } } } } } },
    });
    if (existing && ROLES.includes(existing.role)) throw new ApiError(`${existing.name} already has access with this number.`);
    if (existing?.role === 'DOCTOR') throw new ApiError('This number belongs to a doctor account.');
    // Switching the role would cut a patient off from their own visits.
    if (existing?._count.appointments) throw new ApiError('This number belongs to a patient with visits. Use a different number.');
    if (existing?._count.bookingRequests) throw new ApiError('This number belongs to a patient who is booking a visit right now.');

    const member = existing
      ? await prisma.user.update({ where: { id: existing.id }, data: { name, role }, select: FIELDS })
      : await prisma.user.create({ data: { name, phoneNumber, role }, select: FIELDS });
    return NextResponse.json({ member });
  });
}
