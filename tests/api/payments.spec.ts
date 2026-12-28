import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { env } from '../setup/env.mjs';
import { breakGateway, call, db, doctor, getVisit, hold, minutesFromNow, ok, paidVisit, patient, payGateway, receipt, reception, refundsOf, refused, slot, type Person } from '../lib';

const webhook = (payload: unknown, secret = env.RAZORPAY_WEBHOOK_SECRET) => {
  const raw = JSON.stringify({ event: 'payment.captured', payload });
  return call(null, 'POST', '/api/webhooks/razorpay', raw, { 'x-razorpay-signature': createHmac('sha256', secret).update(raw).digest('hex') });
};
const told = (order: string, pay: string) => webhook({ payment: { entity: { id: pay, order_id: order } } });
const paymentOf = (order: string) => db.payment.findUniqueOrThrow({ where: { gatewayId: order } });
/** Each test that breaks Razorpay uses a fee of its own, so nobody else is affected. */
const priced = async (p: Person, rupees: number) => {
  const h = await hold(p);
  await db.bookingRequest.update({ where: { id: h.id }, data: { amount: rupees * 100 } });
  await db.payment.update({ where: { gatewayId: h.orderId }, data: { amount: rupees * 100 } });
  return h;
};

test('hold, pay, booked: the visit shows as paid and the hold is gone', async () => {
  const p = await patient();
  const { hold: h, visit, pay } = await paidVisit(p, { appointmentType: 'ONLINE' });
  expect(visit.feeDue).toBe(false);
  expect(visit.meetLink).toContain('meet.google.com');
  expect(await getVisit(visit.id)).toMatchObject({ feeAmount: 500, paymentMethod: 'RAZORPAY', status: 'SCHEDULED' });
  expect(await paymentOf(h.orderId)).toMatchObject({ status: 'PAID', paymentId: pay.id, appointmentId: visit.id });
  expect((await ok(p, 'GET', '/api/bookings')).pending).toBeNull();
});

test('saying “I paid” without paying books nothing', async () => {
  const p = await patient();
  const h = await hold(p);
  expect((await ok(p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, 'pay_invented'))).state, 'a good signature but no money').toBe('WAITING');
  await refused(400, /does not belong/, p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, 'pay_x', 'wrong-secret'));
  await refused(400, /does not belong/, p, 'POST', `/api/bookings/${h.id}`, { razorpay_payment_id: 'pay_x' });
  const other = await hold(p, { bookedForName: 'Two', relation: 'Child' });
  await refused(400, /does not belong/, p, 'POST', `/api/bookings/${h.id}`, receipt(other.orderId, 'pay_x'));
  expect(await db.appointment.count({ where: { patientId: p.id } })).toBe(0);
});

test('too little money, or money not taken yet', async () => {
  const p = await patient();
  const h = await hold(p);
  await payGateway(h.orderId, { amount: 100 });
  await payGateway(h.orderId, { status: 'failed' });
  await payGateway(h.orderId, { status: 'created' });
  expect((await ok(p, 'POST', `/api/bookings/${h.id}`, {})).state).toBe('WAITING');
  const late = await payGateway(h.orderId, { status: 'authorized' }); // approved by the bank, collected by us
  expect((await ok(p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, late.id))).state).toBe('BOOKED');
});

test('browser, webhook and list all report one payment at once: one visit', async () => {
  const p = await patient();
  const h = await hold(p);
  const pay = await payGateway(h.orderId);
  const all = await Promise.all([
    call(p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, pay.id)),
    told(h.orderId, pay.id),
    told(h.orderId, pay.id),
    call(p, 'GET', '/api/bookings'),
    call(p, 'GET', '/api/appointments'),
    call(p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, pay.id)),
  ]);
  expect(all.filter((r) => r.status !== 200).map((r) => r.text)).toEqual([]);
  expect(await db.appointment.count({ where: { patientId: p.id } })).toBe(1);
  expect((await paymentOf(h.orderId)).status).toBe('PAID');
  expect(await refundsOf(pay.id)).toEqual([]);
  await told(h.orderId, pay.id); // and again much later
  expect(await db.appointment.count({ where: { patientId: p.id } })).toBe(1);
});

test('paid, then the browser was closed: the visit still appears', async () => {
  const p = await patient();
  const h = await hold(p);
  await payGateway(h.orderId);
  const { appointments } = await ok(p, 'GET', '/api/appointments');
  expect(appointments).toHaveLength(1);
  expect(appointments[0].paymentMethod).toBe('RAZORPAY');
});

test('paid after the time went to someone else: the money goes back once', async () => {
  const [late, quick] = [await patient(), await patient()];
  const h = await hold(late);
  await ok(late, 'DELETE', `/api/bookings/${h.id}`);
  await ok(quick, 'POST', '/api/bookings', { scheduledAt: h.scheduledAt, appointmentType: 'OFFLINE', payAtClinic: true });
  const pay = await payGateway(h.orderId);
  expect((await ok(late, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, pay.id))).state).toBe('REFUNDED');
  await Promise.all([told(h.orderId, pay.id), told(h.orderId, pay.id)]);
  expect(await refundsOf(pay.id)).toHaveLength(1);
  expect((await refundsOf(pay.id))[0].amount).toBe(50_000);
  expect((await paymentOf(h.orderId)).status).toBe('REFUNDED');
  expect(await db.appointment.count({ where: { patientId: late.id } })).toBe(0);
});

test('paid after the hold ran out but the time is still free: booked', async () => {
  const p = await patient();
  const h = await hold(p);
  await db.bookingRequest.update({ where: { id: h.id }, data: { heldUntil: new Date(Date.now() - 60_000) } });
  const pay = await payGateway(h.orderId);
  expect((await ok(p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, pay.id))).state).toBe('BOOKED');
});

test('chose “pay at clinic”, then the first payment went through anyway: money back, one visit', async () => {
  const p = await patient();
  const h = await hold(p);
  const { appointment } = await ok(p, 'POST', `/api/bookings/${h.id}`, { payAtClinic: true });
  const pay = await payGateway(h.orderId);
  await told(h.orderId, pay.id);
  expect(await refundsOf(pay.id)).toHaveLength(1);
  expect(await db.appointment.findMany({ where: { patientId: p.id }, select: { id: true } })).toEqual([{ id: appointment.id }]);
});

test('patient cancels in time: full refund, and the fee no longer counts', async () => {
  const p = await patient();
  const { visit, pay } = await paidVisit(p);
  expect((await ok(p, 'PATCH', `/api/appointments/${visit.id}`, { status: 'CANCELLED' })).refund).toBe('FULL');
  expect(await refundsOf(pay.id)).toHaveLength(1);
  expect(await getVisit(visit.id)).toMatchObject({ status: 'CANCELLED', feeAmount: null, paidAt: null, payments: [{ status: 'REFUNDED' }] });
});

test('patient cancels less than 4 hours before: no refund', async () => {
  const p = await patient();
  const { visit, pay } = await paidVisit(p);
  await db.appointment.update({ where: { id: visit.id }, data: { scheduledAt: minutesFromNow(239) } });
  expect((await ok(p, 'PATCH', `/api/appointments/${visit.id}`, { status: 'CANCELLED' })).refund).toBe('NONE');
  expect(await refundsOf(pay.id)).toEqual([]);
  expect(await getVisit(visit.id)).toMatchObject({ status: 'CANCELLED', feeAmount: 500, payments: [{ status: 'PAID' }] });
  // The clinic pressing cancel afterwards changes nothing.
  await refused(400, /already cancelled/, await reception(), 'PATCH', `/api/appointments/${visit.id}`, { status: 'CANCELLED' });
  expect(await refundsOf(pay.id)).toEqual([]);
});

test('the clinic cancels: always a full refund, even a minute before', async () => {
  const { visit, pay } = await paidVisit(await patient());
  await db.appointment.update({ where: { id: visit.id }, data: { scheduledAt: minutesFromNow(1) } });
  expect((await ok(await reception(), 'PATCH', `/api/appointments/${visit.id}`, { status: 'CANCELLED' })).refund).toBe('FULL');
  expect(await refundsOf(pay.id)).toHaveLength(1);
});

test('patient and clinic cancel at the same moment: one refund', async () => {
  const p = await patient();
  const { visit, pay } = await paidVisit(p);
  const desk = await reception();
  const all = await Promise.all([p, desk, p, desk].map((who) => call(who, 'PATCH', `/api/appointments/${visit.id}`, { status: 'CANCELLED' })));
  expect(all.filter((r) => r.status === 200)).toHaveLength(1);
  expect(all.every((r) => r.status < 500)).toBe(true);
  expect(await refundsOf(pay.id)).toHaveLength(1);
});

test('a fee paid online cannot be changed at the desk', async () => {
  const { visit } = await paidVisit(await patient());
  for (const payment of [null, { amount: 1, method: 'CASH' }]) await refused(409, /paid online/, await reception(), 'PATCH', `/api/appointments/${visit.id}`, { payment });
  expect((await getVisit(visit.id)).feeAmount).toBe(500);
});

test('Razorpay is down while booking: the time is let go and reception has the lead', async () => {
  const doc = await db.doctorProfile.findUniqueOrThrow({ where: { id: (await doctor()).doctorId! } });
  const two = await db.doctorProfile.create({
    data: {
      fullName: 'Dr Down', specialization: 'x', consultationFee: 731, slotDurationMinutes: 5,
      schedules: { create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startTime: '00:00', endTime: '23:55' })) },
      user: { create: { name: 'Dr Down', role: 'DOCTOR', phoneNumber: `+916${Date.now().toString().slice(-9)}` } },
    },
  });
  expect(doc.id).not.toBe(two.id);
  await breakGateway(73_100, 'down');
  const p = await patient();
  const scheduledAt = await slot();
  await refused(409, /not working right now/, p, 'POST', '/api/bookings', { scheduledAt, doctorId: two.id, appointmentType: 'OFFLINE' });
  const lead = await db.bookingRequest.findFirstOrThrow({ where: { patientId: p.id } });
  expect(lead.status).toBe('OPEN');
  expect(+lead.heldUntil).toBeLessThanOrEqual(Date.now());
  expect((await ok(p, 'GET', '/api/bookings')).pending).toBeNull();
  await breakGateway(73_100, '');
  expect((await ok(p, 'POST', '/api/bookings', { scheduledAt, doctorId: two.id, appointmentType: 'OFFLINE' })).state).toBe('WAITING');
});

test('a refund that fails is shown to reception, then goes through later', async () => {
  const p = await patient();
  const h = await priced(p, 617);
  const pay = await payGateway(h.orderId, { amount: 61_700 });
  const { appointment } = await ok(p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, pay.id));
  await breakGateway(61_700, 'refund');
  await ok(p, 'PATCH', `/api/appointments/${appointment.id}`, { status: 'CANCELLED' });
  const { refunds } = await ok(await reception(), 'GET', '/api/leads');
  expect(refunds.find((r: { paymentId: string }) => r.paymentId === pay.id)).toMatchObject({ rupees: 617, patientName: p.name, error: expect.stringMatching(/balance/) });
  await breakGateway(61_700, '');
  await told(h.orderId, pay.id);
  expect((await paymentOf(h.orderId)).status).toBe('REFUNDED');
  expect(await refundsOf(pay.id)).toHaveLength(1);
});

test('a link from reception, paid: booked once', async () => {
  const p = await patient();
  const h = await hold(p);
  const scheduledAt = await slot();
  await ok(await reception(), 'POST', `/api/leads/${h.id}/link`, { scheduledAt, appointmentType: 'OFFLINE' });
  const { pending } = await ok(p, 'GET', '/api/bookings');
  expect(pending.url, 'the website offers the same link').toContain('rzp.io');
  const link = await db.payment.findFirstOrThrow({ where: { requestId: h.id, kind: 'LINK' } });
  const pay = await payGateway(link.gatewayId);
  await Promise.all([webhook({ payment_link: { entity: { id: link.gatewayId } } }), webhook({ payment_link: { entity: { id: link.gatewayId } } })]);
  const visits = await db.appointment.findMany({ where: { patientId: p.id } });
  expect(visits).toHaveLength(1);
  expect(visits[0].scheduledAt.toISOString()).toBe(scheduledAt);
  // The first checkout is paid as well: that money goes back.
  const twice = await payGateway(h.orderId);
  await told(h.orderId, twice.id);
  expect(await refundsOf(twice.id)).toHaveLength(1);
  expect(await refundsOf(pay.id)).toEqual([]);
});

test('messages that did not come from Razorpay are ignored', async () => {
  const p = await patient();
  const h = await hold(p);
  const pay = await payGateway(h.orderId);
  expect((await webhook({ payment: { entity: { id: pay.id, order_id: h.orderId } } }, 'guess')).status).toBe(401);
  expect((await paymentOf(h.orderId)).status).toBe('CREATED');
  expect((await webhook({})).status, 'a message about nothing we know').toBe(200);
  expect((await webhook({ payment: { entity: { id: 'pay_unknown', order_id: 'order_unknown' } } })).status).toBe(200);
});
