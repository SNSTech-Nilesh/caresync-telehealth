import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { notifyWhatsAppPatientSummary } from '@/lib/services/whatsapp-notify';
import { cancelVisit } from '@/lib/services/payment-service';
import { ApiError, handle, requireDoctor, requireUser } from '@/lib/auth/session';

type Ctx = { params: Promise<{ id: string }> };

const DETAILS = [
  'gender',
  'dateOfBirth',
  'bloodPressure',
  'heartRate',
  'oxygenSaturation',
  'bodyTemperature',
  'respiratoryRate',
  'height',
  'weight',
] as const;

/** One visit with everything the doctor needs to run it. */
export async function GET(req: NextRequest, { params }: Ctx) {
  return handle('Visit GET', async () => {
    const { doctor } = await requireDoctor(req);
    const { id } = await params;
    const visit = await prisma.appointment.findFirst({
      where: { id, doctorId: doctor.id },
      include: {
        patient: { select: { id: true, name: true, phoneNumber: true } },
        prescription: { include: { items: { orderBy: { position: 'asc' } } } },
      },
    });
    if (!visit) throw new ApiError('Visit not found.', 404);

    const [history, used, stocked] = await Promise.all([
      // Same mobile AND same person: family members share a number but not a history.
      prisma.appointment.findMany({
        where: {
          doctorId: doctor.id,
          patientId: visit.patientId,
          bookedForName: visit.bookedForName,
          id: { not: visit.id },
          status: 'COMPLETED',
        },
        include: { prescription: { include: { items: { orderBy: { position: 'asc' } } } } },
        orderBy: { scheduledAt: 'desc' },
        take: 20,
      }),
      prisma.prescriptionItem.findMany({
        where: { prescription: { doctorId: doctor.id } },
        distinct: ['name'],
        select: { name: true },
        take: 300,
      }),
      // Prescribing the name the chemist stocks lets the counter match it without searching.
      prisma.medicine.findMany({ select: { name: true }, take: 1000 }).catch(() => []),
    ]);
    const { qualifications, registrationNumber } = doctor;
    return NextResponse.json({
      visit,
      history,
      medicineNames: [...new Set([...stocked, ...used].map((m) => m.name))],
      letterheadComplete: Boolean(qualifications && registrationNumber),
    });
  });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  return handle('Visit PATCH', async () => {
    const user = await requireUser(req, 'PATIENT', 'DOCTOR', 'RECEPTIONIST');
    const { id } = await params;
    const body = await req.json();
    const visit = await prisma.appointment.findUnique({ where: { id } });
    const own =
      user.role === 'PATIENT'
        ? visit?.patientId === user.id
        : user.role === 'DOCTOR'
          ? visit?.doctorId === user.doctorProfile?.id
          : true;
    if (!visit || !own) throw new ApiError('Visit not found.', 404);

    const data: Prisma.AppointmentUpdateInput = {};
    const status: unknown = body.status;

    if (user.role === 'PATIENT') {
      if (status !== 'CANCELLED') throw new ApiError('You can only cancel a visit here.', 403);
      if (visit.status !== 'SCHEDULED') throw new ApiError('This visit can no longer be cancelled online. Please call the clinic.');
      return NextResponse.json({ success: true, ...(await cancelVisit(visit, 'PATIENT')) });
    } else {
      if (status !== undefined) {
        const allowed = user.role === 'DOCTOR' ? ['COMPLETED', 'NO_SHOW', 'CANCELLED'] : ['NO_SHOW', 'CANCELLED'];
        if (!allowed.includes(String(status))) throw new ApiError('That status change is not allowed.', 403);
        if (visit.status === 'COMPLETED') throw new ApiError('This visit is already finished.');
        if (status === 'CANCELLED') return NextResponse.json({ success: true, ...(await cancelVisit(visit, 'CLINIC')) });
        data.status = String(status);
      }
      for (const key of DETAILS) {
        if (body[key] !== undefined) data[key] = String(body[key] ?? '').trim().slice(0, 40) || null;
      }
      if (body.payment !== undefined) {
        if (visit.paymentMethod === 'RAZORPAY') throw new ApiError('This fee was paid online, so it cannot be changed here.', 409);
        if (body.payment === null) {
          Object.assign(data, { feeAmount: null, paymentMethod: null, paidAt: null });
        } else {
          const amount = Number(body.payment.amount);
          if (!Number.isInteger(amount) || amount < 0 || amount > 1_000_000) throw new ApiError('Enter a valid amount.');
          if (!['CASH', 'UPI', 'CARD'].includes(body.payment.method)) throw new ApiError('Choose how the fee was paid.');
          Object.assign(data, { feeAmount: amount, paymentMethod: body.payment.method, paidAt: visit.paidAt ?? new Date() });
        }
      }
      if (body.doctorNotes !== undefined) {
        if (user.role !== 'DOCTOR') throw new ApiError('Only the doctor can edit notes.', 403);
        data.doctorNotes = String(body.doctorNotes ?? '').trim().slice(0, 10_000) || null;
      }
    }

    const updated = await prisma.appointment.update({ where: { id }, data, include: { patient: true, doctor: true } });
    // The WhatsApp summary goes out once, when the doctor finishes the visit.
    const whatsappNotified = data.status === 'COMPLETED' ? await notifyWhatsAppPatientSummary(updated) : false;
    return NextResponse.json({ success: true, whatsappNotified });
  });
}
