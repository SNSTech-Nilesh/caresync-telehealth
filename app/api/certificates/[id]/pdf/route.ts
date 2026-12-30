import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireUser } from '@/lib/auth/session';
import { ageFrom } from '@/lib/clinic-time';
import { renderCertificatePdf } from '@/lib/prescription/pdf';

/** The certificate as a PDF, for reception to hand over or the doctor who saw the patient. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Medical certificate PDF', async () => {
    const user = await requireUser(req, 'RECEPTIONIST', 'DOCTOR');
    const { id } = await params;
    const cert = await prisma.medicalCertificate.findUnique({
      where: { id },
      include: {
        appointment: {
          select: {
            bookedForName: true,
            dateOfBirth: true,
            gender: true,
            scheduledAt: true,
            doctorId: true,
            patient: { select: { name: true } },
            doctor: {
              select: {
                fullName: true,
                qualifications: true,
                registrationNumber: true,
                specialization: true,
                clinicName: true,
                clinicPhone: true,
                clinicAddress: true,
              },
            },
          },
        },
      },
    });
    if (!cert) throw new ApiError('Certificate not found.', 404);
    if (user.role === 'DOCTOR' && cert.appointment.doctorId !== user.doctorProfile?.id) throw new ApiError('Certificate not found.', 404);

    const a = cert.appointment;
    const pdf = await renderCertificatePdf({
      number: cert.number,
      restFrom: cert.restFrom,
      restDays: cert.restDays,
      reason: cert.reason,
      issuedAt: cert.issuedAt,
      patientName: a.bookedForName || a.patient.name,
      ageSex: [ageFrom(a.dateOfBirth, a.scheduledAt), a.gender].filter(Boolean).join(', '),
      examinedOn: a.scheduledAt,
      doctor: a.doctor,
    });
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="Medical-certificate-${cert.number}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  });
}
