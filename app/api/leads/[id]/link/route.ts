import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { leadDoctorId } from '@/lib/services/leads';
import { sendPaymentLink } from '@/lib/services/payment-service';

type Ctx = { params: Promise<{ id: string }> };

/** Sends the person a payment link by SMS and holds the time for them. */
export async function POST(req: NextRequest, { params }: Ctx) {
  return handle('Lead link', async () => {
    const user = await requireUser(req, 'RECEPTIONIST', 'DOCTOR');
    const { id } = await params;
    const body = await readJson(req);
    const lead = await prisma.bookingRequest.findFirst({ where: { id, doctorId: await leadDoctorId(user) }, select: { id: true } });
    if (!lead) throw new ApiError('Lead not found.', 404);
    const { payment, heldUntil } = await sendPaymentLink(id, {
      scheduledAt: new Date(body.scheduledAt),
      appointmentType: body.appointmentType === 'OFFLINE' ? 'OFFLINE' : 'ONLINE',
      sms: true,
    });
    await prisma.bookingRequest.update({ where: { id }, data: { calledAt: new Date() } });
    return NextResponse.json({ url: payment.url, heldUntil });
  });
}
