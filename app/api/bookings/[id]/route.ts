import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { bookPayAtClinic, confirmedView } from '@/lib/services/booking-service';
import { checkoutSignatureOk, closeLinks, closeOldLinks, pendingView, releaseHold, syncPayment } from '@/lib/services/payment-service';

type Ctx = { params: Promise<{ id: string }> };

async function own(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req, 'PATIENT');
  const { id } = await params;
  const load = () =>
    prisma.bookingRequest.findFirst({
      where: { id, patientId: user.id },
      include: { payments: { orderBy: { createdAt: 'desc' }, include: { appointment: true } } },
    });
  const request = await load();
  if (!request) throw new ApiError('Booking not found.', 404);
  return { user, request, load };
}

/**
 * Asks Razorpay whether the fee has arrived. The browser's word for it is never enough.
 * `payAtClinic` turns the held time into a booked visit whose fee is paid at reception.
 */
export async function POST(req: NextRequest, ctx: Ctx) {
  return handle('Booking check', async () => {
    const { user, request, load } = await own(req, ctx);
    const body: Record<string, unknown> = await readJson(req).catch(() => ({}));
    if (body.razorpay_payment_id) {
      const known = request.payments.some(
        (p) =>
          p.kind === 'CHECKOUT' && checkoutSignatureOk(p.gatewayId, String(body.razorpay_payment_id), String(body.razorpay_signature ?? ''))
      );
      if (!known) throw new ApiError('That payment does not belong to this booking.');
    }
    // A payment the browser just reported is checked at once; background polling is spaced out.
    const gap = body.razorpay_payment_id || body.payAtClinic ? 0 : 4_000;
    for (const p of request.payments) {
      if (p.status === 'CREATED' && (!p.checkedAt || Date.now() - +p.checkedAt > gap)) {
        await syncPayment(p.id).catch((err) => console.error('[Booking check]', err));
      }
    }

    const now = await load();
    const booked = now!.payments.find((p) => p.appointment && p.status === 'PAID')?.appointment;
    if (booked) return NextResponse.json({ state: 'BOOKED', appointment: confirmedView(booked) });
    if (now!.payments.some((p) => p.status.startsWith('REFUND'))) return NextResponse.json({ state: 'REFUNDED' });
    if (body.payAtClinic === true && now!.status === 'OPEN') {
      if (now!.appointmentType !== 'OFFLINE') throw new ApiError('Video calls are paid online.');
      // Money that still arrives through the open payment finds the time taken and is sent back.
      const visit = await bookPayAtClinic({
        patientPhone: user.phoneNumber,
        patientName: user.name,
        bookedForName: now!.patientName,
        relation: now!.relation ?? undefined,
        gender: now!.gender ?? undefined,
        dateOfBirth: now!.dateOfBirth ?? undefined,
        doctorId: now!.doctorId,
        scheduledAt: now!.scheduledAt,
        chiefComplaint: now!.chiefComplaint ?? undefined,
        source: now!.source as 'WEB' | 'WHATSAPP',
      });
      await closeOldLinks(user.id);
      return NextResponse.json({ state: 'BOOKED', appointment: confirmedView(visit) });
    }
    const open = now!.payments.find((p) => p.status === 'CREATED');
    if (now!.status === 'OPEN' && open && +now!.heldUntil > Date.now()) {
      return NextResponse.json({ state: 'WAITING', pending: pendingView(now!, open) });
    }
    return NextResponse.json({ state: 'EXPIRED' });
  });
}

/** Gives the held time back. Reception still sees who asked. */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  return handle('Booking release', async () => {
    const { request } = await own(req, ctx);
    await releaseHold(request.id);
    await closeLinks(request.id);
    return NextResponse.json({ success: true });
  });
}
