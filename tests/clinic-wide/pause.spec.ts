import { expect, test } from '@playwright/test';
import { clinicDate } from '@/lib/clinic-time';
import { call, doctor, hold, ok, patient, payGateway, receipt, reception, refused, refundsOf, slot } from '../lib';

test.describe.configure({ mode: 'serial' });
const set = async (body: unknown) => ok(await reception(), 'PATCH', '/api/doctor/profile', body);
test.afterEach(() => set({ isOnlineEnabled: true, isOfflineEnabled: true }));

test('reception can pause bookings but not change the doctor’s details', async () => {
  const { profile } = await set({ isOnlineEnabled: false, consultationFee: 1, fullName: 'Changed' });
  expect(profile).toMatchObject({ isOnlineEnabled: false, consultationFee: 500, fullName: 'Dr Meera Iyer' });
});

test('paused video calls cannot be booked or paid for, clinic visits still can', async () => {
  const p = await patient();
  await set({ isOnlineEnabled: false });
  const scheduledAt = await slot();
  expect((await ok(null, 'GET', `/api/appointments?slots=true&type=ONLINE&date=${clinicDate(scheduledAt)}`)).slots).toEqual([]);
  await refused(400, /paused/, p, 'POST', '/api/bookings', { scheduledAt, appointmentType: 'ONLINE' });
  await ok(p, 'POST', '/api/bookings', { scheduledAt, appointmentType: 'OFFLINE', payAtClinic: true });
});

test('paused clinic visits also stop walk-ins and “pay at clinic”', async () => {
  const p = await patient();
  await set({ isOfflineEnabled: false });
  const body = { scheduledAt: await slot(), appointmentType: 'OFFLINE' };
  await refused(400, /paused/, p, 'POST', '/api/bookings', { ...body, payAtClinic: true });
  await refused(400, /paused/, await reception(), 'POST', '/api/appointments', { patientName: 'W', patientPhone: '9811111111', walkIn: true });
});

test('paused while someone was paying: their money goes back', async () => {
  const p = await patient();
  const h = await hold(p);
  await set({ isOfflineEnabled: false });
  const pay = await payGateway(h.orderId);
  expect((await ok(p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, pay.id))).state).toBe('REFUNDED');
  expect(await refundsOf(pay.id)).toHaveLength(1);
});

test('the fee changes while someone is paying: they pay what they were shown', async () => {
  const [p, d] = [await patient(), await doctor()];
  const h = await hold(p);
  try {
    await ok(d, 'PATCH', '/api/doctor/profile', { consultationFee: 650 });
    const pay = await payGateway(h.orderId);
    expect(pay.amount).toBe(50_000);
    expect((await ok(p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, pay.id))).state).toBe('BOOKED');
    expect((await hold(await patient())).rupees).toBe(650);
  } finally {
    await ok(d, 'PATCH', '/api/doctor/profile', { consultationFee: 500 });
  }
});

test('a free consultation is booked at once, without a payment', async () => {
  const [p, d] = [await patient(), await doctor()];
  try {
    await ok(d, 'PATCH', '/api/doctor/profile', { consultationFee: 0 });
    expect((await call(p, 'POST', '/api/bookings', { scheduledAt: await slot(), appointmentType: 'OFFLINE' })).json.state).toBe('BOOKED');
  } finally {
    await ok(d, 'PATCH', '/api/doctor/profile', { consultationFee: 500 });
  }
});
