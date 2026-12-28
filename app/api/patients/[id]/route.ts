import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireDoctor } from '@/lib/auth/session';

/** A patient's whole record with this doctor. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Patient GET', async () => {
    const { doctor } = await requireDoctor(req);
    const { id } = await params;
    const patient = await prisma.user.findFirst({
      where: { id, role: 'PATIENT', appointments: { some: { doctorId: doctor.id } } },
      select: { id: true, name: true, phoneNumber: true, createdAt: true },
    });
    if (!patient) throw new ApiError('Patient not found.', 404);
    const visits = await prisma.appointment.findMany({
      where: { patientId: id, doctorId: doctor.id },
      include: { prescription: { include: { items: { orderBy: { position: 'asc' } } } } },
      orderBy: { scheduledAt: 'desc' },
    });
    return NextResponse.json({ patient, visits });
  });
}
