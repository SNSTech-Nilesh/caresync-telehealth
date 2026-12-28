import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { bookAppointment, confirmedView } from '@/lib/services/booking-service';
import { closeOldLinks } from '@/lib/services/payment-service';
import { leadDoctorId } from '@/lib/services/leads';

type Ctx = { params: Promise<{ id: string }> };

/** Books the person without online payment; reception collects the fee at the desk. */
export async function POST(req: NextRequest, { params }: Ctx) {
  return handle('Lead book', async () => {
    const user = await requireUser(req, 'RECEPTIONIST', 'DOCTOR');
    const { id } = await params;
    const body = await readJson(req);
    const lead = await prisma.bookingRequest.findFirst({ where: { id, doctorId: await leadDoctorId(user) }, include: { patient: true } });
    if (!lead) throw new ApiError('Lead not found.', 404);
    if (lead.status !== 'OPEN') throw new ApiError('This person has already booked.', 409);
    if (!body.scheduledAt) throw new ApiError('Choose a time.');
    const appointment = await bookAppointment({
      patientPhone: lead.patient.phoneNumber,
      patientName: lead.patient.name,
      bookedForName: lead.patientName,
      relation: lead.relation ?? undefined,
      gender: lead.gender ?? undefined,
      dateOfBirth: lead.dateOfBirth ?? undefined,
      doctorId: lead.doctorId,
      scheduledAt: body.scheduledAt,
      appointmentType: body.appointmentType === 'OFFLINE' ? 'OFFLINE' : 'ONLINE',
      chiefComplaint: lead.chiefComplaint ?? undefined,
      source: 'DOCTOR_ADMIN',
    });
    await closeOldLinks(lead.patientId);
    return NextResponse.json({ appointment: confirmedView(appointment) });
  });
}
