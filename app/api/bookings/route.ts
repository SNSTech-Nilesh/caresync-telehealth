import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireUser } from '@/lib/auth/session';
import { bookAppointment, confirmedView, getPrimaryDoctor } from '@/lib/services/booking-service';
import { closeOldLinks, holdSlot, openCheckout, pendingView, syncDue } from '@/lib/services/payment-service';

/** The time this patient is holding and has not paid for yet, so a reload does not lose it. */
export async function GET(req: NextRequest) {
  return handle('Bookings GET', async () => {
    const user = await requireUser(req, 'PATIENT');
    await syncDue(user.id);
    const request = await prisma.bookingRequest.findFirst({
      where: { patientId: user.id, status: 'OPEN', heldUntil: { gt: new Date() }, payments: { some: { status: 'CREATED' } } },
      include: { payments: { where: { status: 'CREATED' }, orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({ pending: request ? pendingView(request, request.payments[0]) : null });
  });
}

/** Holds a time and opens the payment. The visit itself is made only after Razorpay confirms the money. */
export async function POST(req: NextRequest) {
  return handle('Bookings POST', async () => {
    const user = await requireUser(req, 'PATIENT');
    const body = await req.json();
    const text = (v: unknown, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
    if (!body.scheduledAt) throw new ApiError('Choose a time.');
    const details = {
      relation: text(body.relation, 40),
      gender: text(body.gender, 20),
      dateOfBirth: text(body.dateOfBirth, 10),
      doctorId: text(body.doctorId),
      scheduledAt: new Date(body.scheduledAt),
      appointmentType: body.appointmentType === 'OFFLINE' ? ('OFFLINE' as const) : ('ONLINE' as const),
      chiefComplaint: text(body.chiefComplaint, 1000),
      source: 'WEB' as const,
    };

    const doctor = details.doctorId
      ? await prisma.doctorProfile.findUnique({ where: { id: details.doctorId } })
      : await getPrimaryDoctor();
    if (doctor && doctor.consultationFee < 1) {
      const appointment = await bookAppointment({
        ...details,
        patientPhone: user.phoneNumber,
        patientName: user.name,
        bookedForName: text(body.bookedForName),
      });
      return NextResponse.json({ state: 'BOOKED', appointment: confirmedView(appointment) });
    }

    const request = await holdSlot({ ...details, patientId: user.id, patientName: text(body.bookedForName) ?? user.name });
    await closeOldLinks(user.id);
    const payment = await openCheckout(request);
    return NextResponse.json({ state: 'WAITING', pending: pendingView(request, payment) });
  });
}
