import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireDoctor } from '@/lib/auth/session';
import { clinicDate, clinicInstant } from '@/lib/clinic-time';

const nextMonth = (m: string) => {
  const [y, n] = m.split('-').map(Number);
  return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`;
};
const prevMonth = (m: string) => {
  const [y, n] = m.split('-').map(Number);
  return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`;
};

/** Fees collected in a month. Doctor only: reception never sees totals. */
export async function GET(req: NextRequest) {
  return handle('Earnings GET', async () => {
    const { doctor } = await requireDoctor(req);
    const month = req.nextUrl.searchParams.get('month') ?? clinicDate().slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ApiError('Choose a valid month.');

    const from = clinicInstant(`${month}-01`);
    const to = clinicInstant(`${nextMonth(month)}-01`);
    // Compare a running month with the same number of days last month.
    const prevFrom = clinicInstant(`${prevMonth(month)}-01`);
    const running = month === clinicDate().slice(0, 7);
    const prevTo = running ? new Date(Math.min(+from, +prevFrom + (Date.now() - +from))) : from;

    const [paid, previous, unpaid] = await Promise.all([
      prisma.appointment.findMany({
        where: { doctorId: doctor.id, paidAt: { gte: from, lt: to } },
        select: { feeAmount: true, paidAt: true, paymentMethod: true, appointmentType: true },
      }),
      prisma.appointment.aggregate({
        where: { doctorId: doctor.id, paidAt: { gte: prevFrom, lt: prevTo } },
        _sum: { feeAmount: true },
      }),
      prisma.appointment.count({
        where: { doctorId: doctor.id, status: 'COMPLETED', paidAt: null, scheduledAt: { gte: from, lt: to } },
      }),
    ]);

    const byDay: Record<string, number> = {};
    const byMethod: Record<string, number> = {};
    const byType: Record<string, number> = { ONLINE: 0, OFFLINE: 0 };
    let total = 0;
    for (const p of paid) {
      const fee = p.feeAmount ?? 0;
      const day = clinicDate(p.paidAt!);
      total += fee;
      byDay[day] = (byDay[day] ?? 0) + fee;
      byMethod[p.paymentMethod ?? 'OTHER'] = (byMethod[p.paymentMethod ?? 'OTHER'] ?? 0) + fee;
      byType[p.appointmentType] = (byType[p.appointmentType] ?? 0) + fee;
    }
    return NextResponse.json({
      month,
      running,
      total,
      previous: previous._sum.feeAmount ?? 0,
      visits: paid.length,
      unpaid,
      today: byDay[clinicDate()] ?? 0,
      byDay,
      byMethod,
      byType,
    });
  });
}
