import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireUser } from '@/lib/auth/session';
import { clinicDate, clinicDayBounds } from '@/lib/clinic-time';
import { patientNameOf, RX_SELECT, stateOf } from '@/lib/chemist/server';

/** Sent prescriptions that have medicines: one day's, or a search over all of them by name, mobile or number. */
export async function GET(req: NextRequest) {
  return handle('Chemist prescriptions', async () => {
    await requireUser(req, 'CHEMIST');
    const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 100);
    const date = req.nextUrl.searchParams.get('date') || clinicDate();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new ApiError('Choose a valid date.');

    let find: Prisma.PrescriptionWhereInput;
    if (q) {
      const digits = q.replace(/\D/g, '');
      const numeric = /^(rx)?[\s\d+-]+$/i.test(q);
      find = {
        OR: [
          ...(numeric && digits && digits.length <= 7 ? [{ number: Number(digits) }] : []),
          ...(numeric && digits.length >= 4 && !/^rx/i.test(q) ? [{ patient: { phoneNumber: { contains: digits.slice(-10) } } }] : []),
          { appointment: { bookedForName: { contains: q, mode: 'insensitive' } } },
          { patient: { name: { contains: q, mode: 'insensitive' } } },
        ],
      };
    } else {
      const { dayStart, dayEnd } = clinicDayBounds(date);
      find = { issuedAt: { gte: dayStart, lte: dayEnd } };
    }
    const rows = await prisma.prescription.findMany({
      where: { AND: [{ status: 'ISSUED', items: { some: {} } }, find] },
      select: RX_SELECT,
      orderBy: { issuedAt: 'desc' },
      take: q ? 50 : 300,
    });
    return NextResponse.json({
      prescriptions: rows.map((rx) => ({
        id: rx.id,
        number: rx.number,
        revision: rx.revision,
        issuedAt: rx.issuedAt,
        patientName: patientNameOf(rx),
        phoneNumber: rx.patient.phoneNumber,
        medicines: rx.items.length,
        state: stateOf(rx),
      })),
    });
  });
}
