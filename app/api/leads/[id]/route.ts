import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { leadDoctorId } from '@/lib/services/leads';
import { closeLinks } from '@/lib/services/payment-service';

type Ctx = { params: Promise<{ id: string }> };

/** Notes how a call went. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  return handle('Lead PATCH', async () => {
    const user = await requireUser(req, 'RECEPTIONIST', 'DOCTOR');
    const { id } = await params;
    const { outcome, note } = await readJson(req);
    if (!['CALL_LATER', 'NOT_INTERESTED', 'NEW'].includes(outcome)) throw new ApiError('Choose how the call went.');
    const mine = { id, doctorId: await leadDoctorId(user), status: 'OPEN' };
    const now = new Date();
    const { count } = await prisma.bookingRequest.updateMany({
      where: mine,
      data: {
        outcome,
        ...(typeof note === 'string' ? { note: note.trim().slice(0, 500) || null } : {}),
        ...(outcome === 'NEW' ? {} : { calledAt: now }),
        ...(outcome === 'NOT_INTERESTED' ? { heldUntil: now } : {}),
      },
    });
    if (!count) throw new ApiError('This person has already booked.', 409);
    if (outcome === 'NOT_INTERESTED') await closeLinks(id);
    return NextResponse.json({ success: true });
  });
}
