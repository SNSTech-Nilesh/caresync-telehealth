import { expect, test } from '@playwright/test';
import { call, db, getVisit, ok, patient, refused, slot, visit } from '../lib';

const DAY = 86_400_000;
const url = (id: string) => `/api/appointments/${id}/reschedule`;

test('a booked visit moves to another free listed time, and only the patient can move it', async () => {
  const p = await patient();
  const [a, b] = [await slot(), await slot()];
  const v = await visit(p, { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: new Date(a) });

  await refused(400, /different time or visit type/, p, 'POST', url(v.id), { scheduledAt: a, appointmentType: 'OFFLINE' });
  await refused(404, /not found/, await patient(), 'POST', url(v.id), { scheduledAt: b });

  await ok(p, 'POST', url(v.id), { scheduledAt: b, appointmentType: 'OFFLINE' });
  expect((await getVisit(v.id)).scheduledAt.toISOString()).toBe(b);
});

test('a visit cannot move onto a time someone else has, or into the past', async () => {
  const p = await patient();
  const busy = await slot();
  const v = await visit(p, { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: new Date(await slot()) });
  await visit(await patient(), { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: new Date(busy) });

  await refused(400, /already booked/, p, 'POST', url(v.id), { scheduledAt: busy });
  await refused(400, /already passed/, p, 'POST', url(v.id), { scheduledAt: new Date(Date.now() - DAY).toISOString() });
  expect((await getVisit(v.id)).status).toBe('SCHEDULED');
});

test('a clinic visit becomes a video call on a free video slot, with a Meet link', async () => {
  const p = await patient();
  // Already paid online, so it may become a video call.
  const v = await visit(p, { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: new Date(await slot()), paidAt: new Date(), paymentMethod: 'RAZORPAY', feeAmount: 500 });
  await ok(p, 'POST', url(v.id), { scheduledAt: await slot(), appointmentType: 'ONLINE' });
  expect(await getVisit(v.id)).toMatchObject({ appointmentType: 'ONLINE' });
  expect((await getVisit(v.id)).meetLink).toContain('meet.google.com');
});

test('a video call goes back to the clinic, and its Meet link is dropped', async () => {
  const p = await patient();
  const v = await visit(p, { status: 'SCHEDULED', appointmentType: 'ONLINE', scheduledAt: new Date(await slot()), meetLink: 'https://meet.google.com/abc-defg-hij' });
  await ok(p, 'POST', url(v.id), { scheduledAt: await slot(), appointmentType: 'OFFLINE' });
  expect(await getVisit(v.id)).toMatchObject({ appointmentType: 'OFFLINE', meetLink: null });
});

test('money: a fee paid at the clinic keeps the visit there, and an unpaid clinic fee must be paid online before it becomes a video call', async () => {
  const p = await patient();
  const paid = await visit(p, { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: new Date(await slot()), paidAt: new Date(), paymentMethod: 'CASH', feeAmount: 500 });
  await refused(409, /stay at the clinic/, p, 'POST', url(paid.id), { scheduledAt: await slot(), appointmentType: 'ONLINE' });

  const unpaid = await visit(p, { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: new Date(await slot()) });
  await refused(409, /Pay online to change/, p, 'POST', url(unpaid.id), { scheduledAt: await slot(), appointmentType: 'ONLINE' });
});

test('deleting data: refused while a visit is still to come; otherwise every record of that patient goes, and nobody else’s', async () => {
  const p = await patient();
  const keep = await patient();
  const upcoming = await visit(p, { status: 'SCHEDULED', scheduledAt: new Date(await slot()) });
  await refused(409, /Cancel or finish your upcoming visits/, p, 'DELETE', '/api/account');
  await db.appointment.delete({ where: { id: upcoming.id } });

  // A finished visit, a paid booking request and its payment: all of it goes.
  const done = await visit(p, { status: 'COMPLETED', scheduledAt: new Date(Date.now() - DAY) });
  const doctorId = done.doctorId;
  const req = await db.bookingRequest.create({
    data: { patientId: p.id, doctorId, patientName: p.name, appointmentType: 'OFFLINE', scheduledAt: new Date(Date.now() - DAY), amount: 50_000, heldUntil: new Date(0), status: 'BOOKED' },
  });
  await db.payment.create({ data: { requestId: req.id, appointmentId: done.id, kind: 'CHECKOUT', gatewayId: `order_del_${req.id}`, paymentId: `pay_del_${req.id}`, amount: 50_000, status: 'PAID' } });
  const kept = await visit(keep, { status: 'SCHEDULED', scheduledAt: new Date(await slot()) });

  expect(await ok(p, 'GET', '/api/account')).toMatchObject({ visits: 1, requests: 1, payments: 1 });
  await ok(p, 'DELETE', '/api/account');

  expect(await db.user.findUnique({ where: { id: p.id } })).toBeNull();
  expect(await db.appointment.count({ where: { patientId: p.id } })).toBe(0);
  expect(await db.bookingRequest.count({ where: { patientId: p.id } })).toBe(0);
  expect(await db.payment.count({ where: { requestId: req.id } })).toBe(0);
  expect(await getVisit(kept.id)).toMatchObject({ status: 'SCHEDULED' });
  expect((await call(p, 'GET', '/api/appointments')).status).toBe(401);
});

test('a visit can not be changed in the last 2 hours before it', async () => {
  const p = await patient();
  const soon = new Date(Date.now() + 90 * 60_000);
  const v = await visit(p, { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: soon });
  await refused(409, /Changes close 2 hours before/, p, 'POST', url(v.id), { scheduledAt: await slot() });
  expect((await getVisit(v.id)).scheduledAt.toISOString()).toBe(soon.toISOString());
});
