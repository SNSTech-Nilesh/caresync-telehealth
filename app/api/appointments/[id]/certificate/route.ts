import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { isDate } from '@/lib/clinic-time';
import { clean, wholeNumber } from '@/lib/chemist/server';

/** Reception makes a medical certificate for a visit that went ahead. The PDF is then downloaded from its own address. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Medical certificate POST', async () => {
    const user = await requireUser(req, 'RECEPTIONIST');
    const { id } = await params;
    const appointment = await prisma.appointment.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!appointment) throw new ApiError('Visit not found.', 404);
    if (appointment.status !== 'CHECKED_IN' && appointment.status !== 'COMPLETED') {
      throw new ApiError('A medical certificate is given for a visit that the patient has attended.');
    }

    const body = await readJson(req);
    if (!isDate(body.restFrom)) throw new ApiError('Choose the first day of rest.');
    const restDays = wholeNumber(body.restDays, 'the number of rest days', 1, 365);
    const reason = clean(body.reason, 200) || null;

    const certificate = await prisma.medicalCertificate.create({
      data: { appointmentId: id, restFrom: body.restFrom, restDays, reason, issuedBy: user.name },
      select: { id: true, number: true },
    });
    return NextResponse.json({ certificate });
  });
}
