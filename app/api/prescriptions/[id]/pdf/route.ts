import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireUser } from '@/lib/auth/session';
import { renderMedicinesPdf, renderPrescriptionPdf } from '@/lib/prescription/pdf';

const DOCTOR = {
  fullName: true,
  qualifications: true,
  registrationNumber: true,
  specialization: true,
  clinicName: true,
  clinicPhone: true,
  clinicAddress: true,
} as const;

/** `?copy=medicines` is the chemist's copy. Its query never loads anything clinical. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Prescription PDF', async () => {
    const user = await requireUser(req);
    const { id } = await params;
    const medicinesOnly = req.nextUrl.searchParams.get('copy') === 'medicines';

    const access = await prisma.prescription.findUnique({
      where: { id },
      select: { status: true, patientId: true, doctorId: true },
    });
    const allowed =
      access &&
      (user.role === 'DOCTOR'
        ? access.doctorId === user.doctorProfile?.id
        : access.status === 'ISSUED' && (user.role === 'RECEPTIONIST' || (user.role === 'CHEMIST' && medicinesOnly) || access.patientId === user.id));
    if (!allowed) throw new ApiError('Prescription not found.', 404);

    let pdf: Buffer;
    let number: number;
    if (medicinesOnly) {
      const rx = await prisma.prescription.findUniqueOrThrow({
        where: { id },
        select: {
          number: true,
          status: true,
          revision: true,
          issuedAt: true,
          items: { orderBy: { position: 'asc' } },
          doctor: { select: DOCTOR },
          appointment: { select: { bookedForName: true } },
        },
      });
      number = rx.number;
      pdf = await renderMedicinesPdf(rx);
    } else {
      const rx = await prisma.prescription.findUniqueOrThrow({
        where: { id },
        include: {
          items: { orderBy: { position: 'asc' } },
          doctor: { select: DOCTOR },
          patient: { select: { name: true, phoneNumber: true } },
          appointment: true,
        },
      });
      number = rx.number;
      pdf = await renderPrescriptionPdf(rx);
    }

    const name = `${medicinesOnly ? 'Medicines' : 'Prescription'}-${number}.pdf`;
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${name}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  });
}
