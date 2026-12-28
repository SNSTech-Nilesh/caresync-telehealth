import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { handle, requireDoctor } from '@/lib/auth/session';

/** The doctor's patients, most recent visit first. Search by mobile number or name. */
export async function GET(req: NextRequest) {
  return handle('Patients GET', async () => {
    const { doctor } = await requireDoctor(req);
    const q = req.nextUrl.searchParams.get('q')?.trim() ?? '';
    const digits = /[a-z]/i.test(q) ? '' : q.replace(/\D/g, '').slice(-10);

    const patients = await prisma.user.findMany({
      where: {
        role: 'PATIENT',
        appointments: { some: { doctorId: doctor.id } },
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { appointments: { some: { doctorId: doctor.id, bookedForName: { contains: q, mode: 'insensitive' } } } },
                ...(digits.length >= 3 ? [{ phoneNumber: { contains: digits } }] : []),
              ],
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        phoneNumber: true,
        appointments: {
          where: { doctorId: doctor.id },
          select: { scheduledAt: true, status: true, bookedForName: true },
          orderBy: { scheduledAt: 'desc' },
        },
      },
    });

    const rows = patients
      .map(({ appointments, ...p }) => {
        const seen = appointments.filter((a) => a.status === 'COMPLETED');
        const members = new Set(appointments.map((a) => a.bookedForName).filter((n) => n && n !== p.name));
        return {
          ...p,
          visits: seen.length,
          lastVisit: seen[0]?.scheduledAt ?? null,
          family: [...members],
          latest: +appointments[0].scheduledAt,
        };
      })
      .sort((a, b) => b.latest - a.latest)
      .slice(0, 200);
    return NextResponse.json({ patients: rows });
  });
}
