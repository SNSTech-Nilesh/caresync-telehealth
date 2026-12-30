import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireUser } from '@/lib/auth/session';
import { clinicDate, clinicDayBounds, isDate } from '@/lib/clinic-time';
import { labOf } from '@/lib/lab/server';
import { STAGES, type Stage } from '@/lib/lab/types';

const SELECT = {
  id: true,
  testName: true,
  status: true,
  sentAt: true,
  dueAt: true,
  sampleCollectedAt: true,
  processingAt: true,
  reportedAt: true,
  reportName: true,
  price: true,
  indication: true,
  doctorPhone: true,
  labNote: true,
  prescription: {
    select: {
      number: true,
      issuedAt: true,
      doctor: { select: { fullName: true } },
      patient: { select: { id: true, name: true } },
      appointment: { select: { bookedForName: true, dateOfBirth: true, gender: true, scheduledAt: true } },
    },
  },
} satisfies Prisma.LabOrderSelect;

/**
 * This laboratory's tests. With no dates: what is still open, plus reports from the last two weeks.
 * With `from` and `to` (clinic dates): everything sent in that range, for billing and patient history.
 * Only what a lab needs is sent: no phone numbers of patients, no notes from reception.
 */
export async function GET(req: NextRequest) {
  return handle('Lab orders GET', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await labOf(user.id);
    const sp = req.nextUrl.searchParams;
    const from = sp.get('from');
    const to = sp.get('to');
    const status = sp.get('status');
    const q = (sp.get('q') ?? '').trim().slice(0, 100);
    if ((from || to) && (!isDate(from) || !isDate(to) || from! > to!)) throw new ApiError('Choose a valid date range.');
    if (status && !STAGES.includes(status as Stage)) throw new ApiError('Choose a valid stage.');

    const where: Prisma.LabOrderWhereInput = { labId: lab.id };
    if (from && to) {
      where.sentAt = { gte: clinicDayBounds(from).dayStart, lte: clinicDayBounds(to).dayEnd };
    } else {
      where.OR = [{ status: { not: 'REPORTED' } }, { status: 'REPORTED', reportedAt: { gte: new Date(Date.now() - 14 * 86_400_000) } }];
    }
    if (status) where.status = status;
    if (q) {
      where.AND = [
        {
          OR: [
            { testName: { contains: q, mode: 'insensitive' } },
            { prescription: { patient: { name: { contains: q, mode: 'insensitive' } } } },
            { prescription: { appointment: { bookedForName: { contains: q, mode: 'insensitive' } } } },
          ],
        },
      ];
    }

    const orders = await prisma.labOrder.findMany({
      where,
      orderBy: { sentAt: 'desc' },
      take: from && to ? 2000 : 300,
      select: SELECT,
    });
    return NextResponse.json({ lab: lab.name, today: clinicDate(), orders });
  });
}
