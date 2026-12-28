import { NextRequest } from 'next/server';
import type { Prisma } from '@prisma/client';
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

const MEDICINES = {
  number: true,
  status: true,
  revision: true,
  issuedAt: true,
  patientId: true,
  doctorId: true,
  items: { orderBy: { position: 'asc' } },
  doctor: { select: DOCTOR },
  appointment: { select: { bookedForName: true } },
} satisfies Prisma.PrescriptionSelect;

const FULL = {
  items: { orderBy: { position: 'asc' } },
  doctor: { select: DOCTOR },
  patient: { select: { name: true, phoneNumber: true } },
  appointment: true,
} satisfies Prisma.PrescriptionInclude;

/** `?copy=medicines` is the chemist's copy. Its query never loads anything clinical. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Prescription PDF', async () => {
    const { id } = await params;
    const medicinesOnly = req.nextUrl.searchParams.get('copy') === 'medicines';

    // Read side by side to save a trip to the database. Nothing is used until access is checked below.
    const load = medicinesOnly
      ? { medicines: prisma.prescription.findUnique({ where: { id }, select: MEDICINES }) }
      : { full: prisma.prescription.findUnique({ where: { id }, include: FULL }) };
    const [user, medicines, full] = await Promise.all([requireUser(req), load.medicines, load.full]);

    const rx = medicines ?? full;
    const allowed =
      rx &&
      (user.role === 'DOCTOR'
        ? rx.doctorId === user.doctorProfile?.id
        : rx.status === 'ISSUED' && (user.role === 'RECEPTIONIST' || (user.role === 'CHEMIST' && medicinesOnly) || rx.patientId === user.id));
    if (!allowed) throw new ApiError('Prescription not found.', 404);

    const pdf = full ? await renderPrescriptionPdf(full) : await renderMedicinesPdf(medicines!);

    const name = `${medicinesOnly ? 'Medicines' : 'Prescription'}-${rx.number}.pdf`;
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${name}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  });
}
