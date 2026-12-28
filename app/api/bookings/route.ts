import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { bookAppointment, bookPayAtClinic, confirmedView, getPrimaryDoctor } from '@/lib/services/booking-service';
import { isBirthDate } from '@/lib/clinic-time';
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

/**
 * Paying online holds the time and opens the payment; the visit is made only after Razorpay confirms the money.
 * Paying at the clinic books the visit straight away. Video calls are always paid online.
 */
export async function POST(req: NextRequest) {
  return handle('Bookings POST', async () => {
    const user = await requireUser(req, 'PATIENT');
    const body = await readJson(req);
    const text = (v: unknown, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
    if (!body.scheduledAt) throw new ApiError('Choose a time.');
    const dateOfBirth = text(body.dateOfBirth);
    if (dateOfBirth && !isBirthDate(dateOfBirth)) throw new ApiError('Enter a valid date of birth.');
    if (body.relation && String(body.relation).toLowerCase() !== 'self' && !text(body.bookedForName)) {
      throw new ApiError('Enter the name of the person the visit is for.');
    }
    const details = {
      relation: text(body.relation, 40),
      gender: text(body.gender, 20),
      dateOfBirth,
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

    if (body.payAtClinic === true) {
      if (details.appointmentType !== 'OFFLINE') throw new ApiError('Video calls are paid online.');
      const appointment = await bookPayAtClinic({
        ...details,
        patientPhone: user.phoneNumber,
        patientName: user.name,
        bookedForName: text(body.bookedForName),
      });
      await closeOldLinks(user.id);
      return NextResponse.json({ state: 'BOOKED', appointment: confirmedView(appointment) });
    }

    const request = await holdSlot({ ...details, patientId: user.id, patientName: text(body.bookedForName) ?? user.name });
    await closeOldLinks(user.id);
    const payment = await openCheckout(request);
    return NextResponse.json({ state: 'WAITING', pending: pendingView(request, payment) });
  });
}
