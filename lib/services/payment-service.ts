import type { BookingRequest, Payment } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { hmac, paymentsReady, razorpay, RazorpayError, razorpayKeyId, sameSecret } from '@/lib/payments/razorpay';
import {
  assertBookable,
  assertSlotFree,
  bookAppointment,
  BookingError,
  getPrimaryDoctor,
  lockSlot,
} from '@/lib/services/booking-service';
import { formatDate, formatTime } from '@/lib/clinic-time';
import { REFUND_HOURS } from '@/lib/payments/rules';

const HOLD_MS = 10 * 60_000;
const LINK_MS = 60 * 60_000;
/** Razorpay links must stay open for at least 15 minutes. */
const LINK_MIN_MS = 17 * 60_000;

const PAY_DOWN = 'Online payment is not working right now. Reception has your details and will call you to finish the booking.';

type VisitType = 'ONLINE' | 'OFFLINE';

export interface RequestInput {
  patientId: string;
  patientName: string;
  relation?: string;
  gender?: string;
  dateOfBirth?: string;
  doctorId?: string;
  scheduledAt: Date;
  appointmentType: VisitType;
  chiefComplaint?: string;
  source: 'WEB' | 'WHATSAPP';
}

/** Keeps the time free for 10 minutes and saves who asked, so reception can call if they do not pay. */
export async function holdSlot(input: RequestInput): Promise<BookingRequest> {
  const { scheduledAt, patientId, patientName, appointmentType } = input;
  if (Number.isNaN(+scheduledAt)) throw new BookingError('Invalid appointment time.');
  if (+scheduledAt <= Date.now()) throw new BookingError('That time has already passed. Please choose a future slot.');
  const doctor = input.doctorId
    ? await prisma.doctorProfile.findUnique({ where: { id: input.doctorId } })
    : await getPrimaryDoctor();
  if (!doctor) throw new BookingError('Doctor profile not found', 404);
  await assertBookable(doctor, scheduledAt, appointmentType);

  const recent = await prisma.bookingRequest.count({ where: { patientId, createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
  if (recent >= 10) throw new BookingError('Too many tries in the last hour. Please call the clinic to book.', 429);

  return prisma.$transaction(async (tx) => {
    await lockSlot(tx, doctor.id, scheduledAt); // first, as every other booking does, so two can never wait for each other
    // One person holds one time for each patient, so choosing again lets the earlier time go.
    await tx.bookingRequest.updateMany({
      where: { patientId, patientName: { equals: patientName, mode: 'insensitive' }, status: 'OPEN' },
      data: { status: 'REPLACED', heldUntil: new Date() },
    });
    await assertSlotFree(tx, doctor.id, scheduledAt);
    return tx.bookingRequest.create({
      data: {
        patientId,
        patientName,
        relation: input.relation ?? 'Self',
        gender: input.gender,
        dateOfBirth: input.dateOfBirth,
        doctorId: doctor.id,
        appointmentType,
        scheduledAt,
        chiefComplaint: input.chiefComplaint,
        amount: Math.round(doctor.consultationFee * 100),
        source: input.source,
        heldUntil: new Date(Date.now() + HOLD_MS),
      },
    });
  });
}

/** Lets a held time go. The request stays open as a lead. */
export const releaseHold = (requestId: string) =>
  prisma.bookingRequest.updateMany({ where: { id: requestId, status: 'OPEN' }, data: { heldUntil: new Date() } });

/** Opens the Razorpay order the patient pays on the website. */
export async function openCheckout(request: BookingRequest): Promise<Payment> {
  try {
    const order = await razorpay<{ id: string }>('/orders', {
      amount: request.amount,
      currency: 'INR',
      receipt: request.id,
      notes: { requestId: request.id },
    });
    return await prisma.payment.create({
      data: { requestId: request.id, kind: 'CHECKOUT', gatewayId: order.id, amount: request.amount },
    });
  } catch (err) {
    await releaseHold(request.id);
    if (!(err instanceof RazorpayError)) throw err;
    console.error('[Razorpay order]', err.message);
    throw new BookingError(PAY_DOWN, 409);
  }
}

/** Creates a payment link and keeps the time free until the link closes. */
export async function sendPaymentLink(
  requestId: string,
  { scheduledAt, appointmentType, sms }: { scheduledAt: Date; appointmentType: VisitType; sms: boolean }
) {
  if (!paymentsReady()) throw new BookingError('Online payment is not set up yet. Add the Razorpay keys first.', 409);
  if (Number.isNaN(+scheduledAt)) throw new BookingError('Choose a time.');
  const request = await prisma.bookingRequest.findUnique({ where: { id: requestId }, include: { patient: true, doctor: true } });
  if (!request || request.status !== 'OPEN') throw new BookingError('This person has already booked.', 409);
  const until = new Date(Math.min(Date.now() + LINK_MS, +scheduledAt));
  if (+until - Date.now() < LINK_MIN_MS) {
    throw new BookingError('A payment link needs at least 17 minutes before the visit. Choose a later time, or take the fee at the desk.');
  }
  await assertBookable(request.doctor, scheduledAt, appointmentType);

  // A link sent earlier must not be paid as well as the new one.
  await closeLinks(requestId);
  const amount = Math.round(request.doctor.consultationFee * 100);
  await prisma.$transaction(async (tx) => {
    await lockSlot(tx, request.doctorId, scheduledAt);
    await assertSlotFree(tx, request.doctorId, scheduledAt, request.patientId);
    const { count } = await tx.bookingRequest.updateMany({
      where: { id: requestId, status: 'OPEN' },
      data: { scheduledAt, appointmentType, amount, heldUntil: until, outcome: 'NEW' },
    });
    if (!count) throw new BookingError('This person has already booked.', 409);
  });

  const id = crypto.randomUUID();
  try {
    const link = await razorpay<{ id: string; short_url: string }>('/payment_links', {
      amount,
      currency: 'INR',
      reference_id: id,
      description: `Consultation with ${request.doctor.fullName}, ${formatDate(scheduledAt)} at ${formatTime(scheduledAt)}`,
      customer: { name: request.patientName, contact: request.patient.phoneNumber },
      notify: { sms, email: false },
      reminder_enable: false,
      expire_by: Math.floor(+until / 1000),
      notes: { requestId },
    });
    const payment = await prisma.payment.create({
      data: { id, requestId, kind: 'LINK', gatewayId: link.id, url: link.short_url, amount },
    });
    return { payment, heldUntil: until };
  } catch (err) {
    await releaseHold(requestId);
    if (!(err instanceof RazorpayError)) throw err;
    console.error('[Razorpay link]', err.message);
    throw new BookingError(`The payment link was not sent. ${err.message}`, 409);
  }
}

/** After someone books or asks again, links from their earlier tries must stop working. */
export async function closeOldLinks(patientId: string) {
  const old = await prisma.bookingRequest.findMany({
    where: { patientId, status: { not: 'OPEN' }, payments: { some: { kind: 'LINK', status: 'CREATED' } } },
    select: { id: true },
  });
  for (const { id } of old) await closeLinks(id);
}

/** Holds the time and makes a payment link in one step, for people who are not on the website. */
export async function requestWithLink(input: RequestInput & { sms: boolean }) {
  const request = await holdSlot(input);
  await closeOldLinks(input.patientId);
  const { payment, heldUntil } = await sendPaymentLink(request.id, input).catch(async (err) => {
    await releaseHold(request.id);
    throw err;
  });
  return { request, url: payment.url!, heldUntil, rupees: Math.round(payment.amount / 100) };
}

/** Switches off unpaid links. One that cannot be switched off is still watched, so money sent to it is never lost. */
export async function closeLinks(requestId: string) {
  const open = await prisma.payment.findMany({ where: { requestId, kind: 'LINK', status: 'CREATED' } });
  for (const p of open) {
    try {
      await razorpay(`/payment_links/${p.gatewayId}/cancel`, {});
      await prisma.payment.updateMany({ where: { id: p.id, status: 'CREATED' }, data: { status: 'CLOSED' } });
    } catch (err) {
      console.error('[Razorpay link cancel]', (err as Error).message);
      await syncPayment(p.id);
    }
  }
}

export const checkoutSignatureOk = (orderId: string, paymentId: string, signature: string) =>
  sameSecret(signature, hmac(`${orderId}|${paymentId}`, process.env.RAZORPAY_KEY_SECRET?.trim() ?? ''));

/** Asks Razorpay what happened to this payment and acts on the answer. Safe to run any number of times. */
export async function syncPayment(id: string): Promise<void> {
  const p = await prisma.payment.findUnique({ where: { id } });
  if (!p) return;
  await prisma.payment.update({ where: { id }, data: { checkedAt: new Date() } });

  if (p.status === 'CREATED') {
    const paid = p.kind === 'LINK' ? await paidOnLink(p) : await paidOnOrder(p);
    if (paid) await settle(p.id, paid);
  } else if (p.status === 'REFUND_DUE') {
    await pushRefund(p.id);
  } else if (p.status === 'REFUNDING' && p.refundId) {
    const refund = await razorpay<{ status: string }>(`/refunds/${p.refundId}`);
    await saveRefund(p.id, p.refundId, refund.status);
  }
}

interface GatewayPayment {
  id: string;
  status: string;
  amount: number;
}

async function paidOnOrder(p: Payment): Promise<string | null> {
  const { items } = await razorpay<{ items: GatewayPayment[] }>(`/orders/${p.gatewayId}/payments`);
  const enough = items.filter((i) => i.amount >= p.amount);
  const captured = enough.find((i) => i.status === 'captured');
  if (captured) return captured.id;
  // The bank approved it but the account is set to capture by hand.
  const authorized = enough.find((i) => i.status === 'authorized');
  if (!authorized) return null;
  const done = await razorpay<GatewayPayment>(`/payments/${authorized.id}/capture`, { amount: authorized.amount, currency: 'INR' });
  return done.status === 'captured' ? done.id : null;
}

async function paidOnLink(p: Payment): Promise<string | null> {
  const link = await razorpay<{ status: string; payments?: { payment_id: string }[] | null }>(`/payment_links/${p.gatewayId}`);
  if (link.status === 'paid') return link.payments?.[0]?.payment_id ?? null;
  if (link.status === 'expired' || link.status === 'cancelled') {
    await prisma.payment.updateMany({ where: { id: p.id, status: 'CREATED' }, data: { status: 'CLOSED' } });
  }
  return null;
}

class AlreadySettled extends Error {}

/** The money is in. Books the visit, or sends the money back when the time has gone to someone else. */
async function settle(id: string, paymentId: string) {
  const p = await prisma.payment.findUniqueOrThrow({ where: { id }, include: { request: { include: { patient: true } } } });
  if (p.status !== 'CREATED') return;
  const r = p.request;
  try {
    await bookAppointment({
      patientPhone: r.patient.phoneNumber,
      patientName: r.patient.name,
      bookedForName: r.patientName,
      relation: r.relation ?? undefined,
      gender: r.gender ?? undefined,
      dateOfBirth: r.dateOfBirth ?? undefined,
      doctorId: r.doctorId,
      scheduledAt: r.scheduledAt,
      appointmentType: r.appointmentType as VisitType,
      chiefComplaint: r.chiefComplaint ?? undefined,
      source: r.source as 'WEB' | 'WHATSAPP',
      paid: {
        rupees: Math.round(p.amount / 100),
        record: async (tx, appointmentId) => {
          const mine = await tx.payment.updateMany({
            where: { id, status: 'CREATED' },
            data: { status: 'PAID', paymentId, paidAt: new Date(), appointmentId },
          });
          if (!mine.count) throw new AlreadySettled();
          const first = await tx.bookingRequest.updateMany({
            where: { id: r.id, status: { not: 'BOOKED' } },
            data: { status: 'BOOKED', heldUntil: new Date() },
          });
          if (!first.count) throw new BookingError('This booking was already paid for.', 409);
        },
      },
    });
  } catch (err) {
    if (err instanceof AlreadySettled) return;
    if (!(err instanceof BookingError)) throw err; // a passing fault: the next check tries again
    // Two reports of one payment can race. The loser finds the time taken by its own booking and changes nothing here.
    const { count } = await prisma.payment.updateMany({
      where: { id, status: 'CREATED' },
      data: { status: 'REFUND_DUE', paymentId, paidAt: new Date(), refundReason: 'The time was no longer free when the payment arrived' },
    });
    if (count) await pushRefund(id);
  }
}

async function saveRefund(id: string, refundId: string | null, status: string) {
  await prisma.payment.update({
    where: { id },
    data:
      status === 'processed'
        ? { status: 'REFUNDED', refundId, refundedAt: new Date(), refundError: null }
        : status === 'failed'
          ? { status: 'REFUND_FAILED', refundId, refundError: 'Razorpay could not return the money. Refund it from the Razorpay dashboard.' }
          : { status: 'REFUNDING', refundId, refundError: null },
  });
}

/** Sends the full amount back. The key makes a repeated call return the same refund, never a second one. */
async function pushRefund(id: string) {
  const p = await prisma.payment.findUniqueOrThrow({ where: { id } });
  if (p.status !== 'REFUND_DUE' || !p.paymentId) return;
  try {
    const refund = await razorpay<{ id: string; status: string }>(
      `/payments/${p.paymentId}/refund`,
      { amount: p.amount, speed: 'normal', notes: { reason: p.refundReason ?? '' } },
      { 'X-Refund-Idempotency': `refund-${p.id}` }
    );
    await saveRefund(id, refund.id, refund.status);
  } catch (err) {
    if (!(err instanceof RazorpayError)) throw err;
    if (/fully refunded|already been processed/i.test(err.message)) return saveRefund(id, p.refundId, 'processed');
    console.error('[Razorpay refund]', err.message);
    await prisma.payment.update({ where: { id }, data: { refundError: err.message } }); // stays due and is tried again
  }
}

/** Catches payments whose message from Razorpay never arrived. Called when someone opens a screen that shows them. */
export async function syncDue(patientId?: string) {
  if (!paymentsReady()) return;
  const ago = (ms: number) => new Date(Date.now() - ms);
  const unchecked = (ms: number) => ({ OR: [{ checkedAt: null }, { checkedAt: { lt: ago(ms) } }] });
  const due = await prisma.payment.findMany({
    where: {
      ...(patientId ? { request: { patientId } } : {}),
      OR: [
        { status: 'CREATED', createdAt: { gt: ago(86_400_000) }, ...unchecked(45_000) },
        { status: 'REFUND_DUE', ...unchecked(60_000) },
        { status: 'REFUNDING', ...unchecked(1_800_000) },
      ],
    },
    orderBy: { checkedAt: { sort: 'asc', nulls: 'first' } },
    select: { id: true },
    take: 8,
  });
  await Promise.all(due.map(({ id }) => syncPayment(id).catch((err) => console.error('[Payment check]', err))));
}

/** Cancels a visit and applies the refund rule. */
export async function cancelVisit(
  visit: { id: string; status: string; scheduledAt: Date },
  by: 'PATIENT' | 'CLINIC'
): Promise<{ refund: 'FULL' | 'NONE' | null }> {
  const inTime = +visit.scheduledAt - Date.now() >= REFUND_HOURS * 3_600_000;
  const active = visit.status === 'SCHEDULED' || visit.status === 'CHECKED_IN';
  const giveBack = active && (by === 'CLINIC' || inTime);

  const result = await prisma.$transaction(async (tx) => {
    const { count } = await tx.appointment.updateMany({ where: { id: visit.id, status: visit.status }, data: { status: 'CANCELLED' } });
    if (!count) throw new BookingError('This visit has just changed. Refresh and try again.', 409);
    const paid = await tx.payment.findFirst({ where: { appointmentId: visit.id, status: 'PAID' } });
    if (!paid) return { refund: null };
    if (!giveBack) return { refund: 'NONE' as const };
    await tx.payment.update({
      where: { id: paid.id },
      data: { status: 'REFUND_DUE', refundReason: by === 'CLINIC' ? 'The clinic cancelled the visit' : 'The patient cancelled in time' },
    });
    // Money that goes back is not a fee the doctor earned.
    await tx.appointment.update({ where: { id: visit.id }, data: { feeAmount: null, paymentMethod: null, paidAt: null } });
    return { refund: 'FULL' as const, paymentRow: paid.id };
  });
  if ('paymentRow' in result && result.paymentRow) await pushRefund(result.paymentRow);
  return { refund: result.refund };
}

/** What the website needs to show a held time and take the payment. */
export function pendingView(r: BookingRequest, p: Payment) {
  return {
    id: r.id,
    patientName: r.patientName,
    appointmentType: r.appointmentType as VisitType,
    scheduledAt: r.scheduledAt,
    heldUntil: r.heldUntil,
    rupees: Math.round(p.amount / 100),
    ...(p.kind === 'LINK' ? { url: p.url } : { keyId: razorpayKeyId(), orderId: p.gatewayId, amount: p.amount }),
  };
}

