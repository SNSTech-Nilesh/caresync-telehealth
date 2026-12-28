import { after, NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { handle, requireUser } from '@/lib/auth/session';
import { syncDue } from '@/lib/services/payment-service';
import { leadDoctorId, leadState } from '@/lib/services/leads';

/** People who asked for a time online and have not paid. */
export async function GET(req: NextRequest) {
  return handle('Leads GET', async () => {
    const user = await requireUser(req, 'RECEPTIONIST', 'DOCTOR');
    // Asking Razorpay takes seconds, so the list opens first. What it finds shows at the next refresh.
    after(() => syncDue());
    const doctorId = await leadDoctorId(user);
    const [rows, refunds] = await Promise.all([
      prisma.bookingRequest.findMany({
        where: { doctorId, status: 'OPEN', createdAt: { gt: new Date(Date.now() - 30 * 86_400_000) } },
        include: { patient: true, payments: { where: { status: 'CREATED' }, orderBy: { createdAt: 'desc' } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      prisma.payment.findMany({
        where: { request: { doctorId }, status: { in: ['REFUND_DUE', 'REFUND_FAILED'] }, refundError: { not: null } },
        include: { request: { include: { patient: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    return NextResponse.json({
      leads: rows.map((r) => {
        const state = leadState(r);
        return {
          id: r.id,
          patientName: r.patientName,
          accountName: r.patient.name,
          phoneNumber: r.patient.phoneNumber,
          relation: r.relation,
          appointmentType: r.appointmentType,
          scheduledAt: r.scheduledAt,
          past: +r.scheduledAt <= Date.now(),
          chiefComplaint: r.chiefComplaint,
          rupees: Math.round(r.amount / 100),
          source: r.source,
          createdAt: r.createdAt,
          heldUntil: r.heldUntil,
          state,
          linkUrl: state === 'LINK_SENT' ? (r.payments.find((p) => p.kind === 'LINK')?.url ?? null) : null,
          note: r.note,
          calledAt: r.calledAt,
        };
      }),
      refunds: refunds.map((p) => ({
        id: p.id,
        patientName: p.request.patientName,
        phoneNumber: p.request.patient.phoneNumber,
        rupees: Math.round(p.amount / 100),
        reason: p.refundReason,
        error: p.refundError,
        paymentId: p.paymentId,
      })),
    });
  });
}
