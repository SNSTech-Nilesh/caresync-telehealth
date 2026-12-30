import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { handle, requireUser } from '@/lib/auth/session';
import { labOf } from '@/lib/lab/server';

/** This laboratory's tests still to do, and the ones reported in the last two weeks. Only what a lab needs: no phone numbers, no notes. */
export async function GET(req: NextRequest) {
  return handle('Lab orders GET', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await labOf(user.id);
    const since = new Date(Date.now() - 14 * 86_400_000);
    const orders = await prisma.labOrder.findMany({
      where: { labId: lab.id, OR: [{ status: 'SENT' }, { status: 'REPORTED', reportedAt: { gte: since } }] },
      orderBy: { sentAt: 'desc' },
      take: 300,
      select: {
        id: true,
        testName: true,
        status: true,
        sentAt: true,
        reportedAt: true,
        reportName: true,
        prescription: {
          select: {
            number: true,
            issuedAt: true,
            doctor: { select: { fullName: true } },
            patient: { select: { name: true } },
            appointment: { select: { bookedForName: true, dateOfBirth: true, gender: true, scheduledAt: true } },
          },
        },
      },
    });
    return NextResponse.json({ lab: lab.name, orders });
  });
}
