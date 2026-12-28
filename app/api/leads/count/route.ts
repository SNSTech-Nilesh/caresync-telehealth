import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { handle, requireUser } from '@/lib/auth/session';
import { leadDoctorId } from '@/lib/services/leads';

/** How many people are waiting for a call. */
export async function GET(req: NextRequest) {
  return handle('Leads count', async () => {
    const user = await requireUser(req, 'RECEPTIONIST', 'DOCTOR');
    const now = new Date();
    const count = await prisma.bookingRequest.count({
      where: {
        doctorId: await leadDoctorId(user),
        status: 'OPEN',
        outcome: { not: 'NOT_INTERESTED' },
        heldUntil: { lte: now },
        createdAt: { gt: new Date(+now - 30 * 86_400_000) },
      },
    });
    return NextResponse.json({ count });
  });
}
