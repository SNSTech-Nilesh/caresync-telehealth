import { expect, test } from '@playwright/test';
import { addDays, clinicDate } from '@/lib/clinic-time';
import { call, db, doctor, getVisit, MEDICINE, newName, newPhone, ok, patient, prescription, reception, refused, slot, visit } from '../lib';

const STATES = ['SCHEDULED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
const LIVE = ['SCHEDULED', 'CHECKED_IN'];
const add = async (over: Record<string, unknown> = {}) => ({ patientName: await newName(), patientPhone: await newPhone(), walkIn: true, ...over });

// From every state, every button either role could press.
for (const from of STATES) {
  for (const to of ['NO_SHOW', 'CANCELLED', 'COMPLETED', 'SCHEDULED', 'CHECKED_IN', 'NONSENSE'] as const) {
    test(`a visit that is ${from} is set to ${to}`, async () => {
      const p = await patient();
      const [desk, doc] = [await reception(), await doctor()];
      for (const who of [desk, doc]) {
        const v = await visit(p, { status: from, ...(from === 'CHECKED_IN' ? { tokenNumber: 900 } : {}) });
        const may = to === 'NO_SHOW' || to === 'CANCELLED' || (to === 'COMPLETED' && who === doc);
        const works = may && LIVE.includes(from);
        const r = await call(who, 'PATCH', `/api/appointments/${v.id}`, { status: to });
        expect(r.status, `${who.role}: ${r.text}`).toBe(works ? 200 : may ? 400 : 403);
        expect((await getVisit(v.id)).status).toBe(works ? to : from);
      }
    });
  }

  test(`fee, vitals and check-in on a visit that is ${from}`, async () => {
    const v = await visit(await patient(), { status: from, ...(from === 'CHECKED_IN' ? { tokenNumber: 901 } : {}) });
    const desk = await reception();
    const gone = from === 'CANCELLED' || from === 'NO_SHOW';
    const patch = (body: unknown) => call(desk, 'PATCH', `/api/appointments/${v.id}`, body);
    expect((await patch({ payment: { amount: 500, method: 'CASH' } })).status).toBe(gone ? 400 : 200);
    expect((await patch({ bloodPressure: '120/80' })).status).toBe(gone ? 400 : 200);
    expect(await getVisit(v.id)).toMatchObject(gone ? { feeAmount: null, bloodPressure: null } : { feeAmount: 500, bloodPressure: '120/80' });
    expect((await call(desk, 'POST', '/api/appointments/check-in', { appointmentId: v.id })).status).toBe(from === 'CANCELLED' || from === 'COMPLETED' ? 400 : 200);
  });
}

test('money taken in cash can be un-marked after a cancellation, so it leaves the earnings', async () => {
  const v = await visit(await patient(), { feeAmount: 500, paymentMethod: 'CASH', paidAt: new Date() });
  const desk = await reception();
  await ok(desk, 'PATCH', `/api/appointments/${v.id}`, { status: 'CANCELLED' });
  await ok(desk, 'PATCH', `/api/appointments/${v.id}`, { payment: null });
  expect(await getVisit(v.id)).toMatchObject({ status: 'CANCELLED', feeAmount: null, paymentMethod: null, paidAt: null });
});

test('collect, change, un-mark and collect again', async () => {
  const v = await visit(await patient());
  const desk = await reception();
  const pay = (payment: unknown) => ok(desk, 'PATCH', `/api/appointments/${v.id}`, { payment });
  await pay({ amount: 500, method: 'CASH' });
  const first = (await getVisit(v.id)).paidAt!;
  await pay({ amount: 400, method: 'UPI' });
  const second = await getVisit(v.id);
  expect(second).toMatchObject({ feeAmount: 400, paymentMethod: 'UPI' });
  expect(+second.paidAt!, 'correcting the amount keeps the day it was paid').toBe(+first);
  await pay(null);
  expect(await getVisit(v.id)).toMatchObject({ feeAmount: null, paidAt: null });
  await pay({ amount: 0, method: 'CARD' });
  expect(await getVisit(v.id)).toMatchObject({ feeAmount: 0, paymentMethod: 'CARD' });
  for (const bad of [{ amount: -1, method: 'CASH' }, { amount: 1.5, method: 'CASH' }, { amount: 'abc', method: 'CASH' }, { amount: '', method: 'CASH' }, { amount: null, method: 'CASH' }, { method: 'CASH' }, { amount: 2_000_000, method: 'CASH' }, { amount: 5, method: 'RAZORPAY' }, { amount: 5 }, 5, 'CASH', []]) {
    await refused(400, /./, desk, 'PATCH', `/api/appointments/${v.id}`, { payment: bad });
  }
  expect((await getVisit(v.id)).feeAmount).toBe(0);
});

test('changing one vital leaves the others, and an empty one is cleared', async () => {
  const v = await visit(await patient(), { bloodPressure: '120/80', weight: '60' });
  const desk = await reception();
  await ok(desk, 'PATCH', `/api/appointments/${v.id}`, { heartRate: '72' });
  expect(await getVisit(v.id)).toMatchObject({ bloodPressure: '120/80', weight: '60', heartRate: '72' });
  await ok(desk, 'PATCH', `/api/appointments/${v.id}`, { weight: ' ' });
  expect(await getVisit(v.id)).toMatchObject({ bloodPressure: '120/80', weight: null, heartRate: '72' });
  await refused(403, /Only the doctor/, desk, 'PATCH', `/api/appointments/${v.id}`, { doctorNotes: 'x' });
});

test('check in twice, by hand or at once: one token', async () => {
  const v = await visit(await patient());
  const desk = await reception();
  const all = await Promise.all(Array.from({ length: 6 }, () => ok(desk, 'POST', '/api/appointments/check-in', { appointmentId: v.id })));
  const tokens = new Set(all.map((r) => r.appointment.tokenNumber));
  expect(tokens.size, [...tokens].join()).toBe(1);
  const again = await ok(desk, 'POST', '/api/appointments/check-in', { bookingCode: ` ${v.bookingCode!.toLowerCase()} ` });
  expect(again.appointment.tokenNumber).toBe([...tokens][0]);
});

test('ten people checked in at once all get different tokens', async () => {
  const p = await patient();
  const visits = await Promise.all(Array.from({ length: 5 }, () => visit(p)));
  const desk = await reception();
  const all = await Promise.all([
    ...visits.map((v) => ok(desk, 'POST', '/api/appointments/check-in', { appointmentId: v.id })),
    ...(await Promise.all(visits.map(() => add()))).map((b) => ok(desk, 'POST', '/api/appointments', b)),
  ]);
  const tokens = all.map((r) => r.appointment.tokenNumber);
  expect(new Set(tokens).size, tokens.join()).toBe(10);
});

test('check-in is only for clinic visits, on their own day', async () => {
  const p = await patient();
  const desk = await reception();
  const day = 86_400_000;
  const at = (n: number) => ({ scheduledAt: new Date(Date.now() + n * day) });
  await refused(400, /booked for/, desk, 'POST', '/api/appointments/check-in', { appointmentId: (await visit(p, at(1))).id });
  await refused(400, /booked for/, desk, 'POST', '/api/appointments/check-in', { appointmentId: (await visit(p, at(-1))).id });
  await refused(400, /In-Clinic/, desk, 'POST', '/api/appointments/check-in', { appointmentId: (await visit(p, { appointmentType: 'ONLINE' })).id });
  await refused(404, /No appointment/, desk, 'POST', '/api/appointments/check-in', { bookingCode: 'ZZZZZZZ' });
  await refused(400, /required/, desk, 'POST', '/api/appointments/check-in', {});
});

test('marked as no-show, then they arrive late: they get a token', async () => {
  const v = await visit(await patient());
  const desk = await reception();
  await ok(desk, 'PATCH', `/api/appointments/${v.id}`, { status: 'NO_SHOW' });
  const { appointment } = await ok(desk, 'POST', '/api/appointments/check-in', { appointmentId: v.id });
  expect(appointment.tokenNumber).toBeGreaterThan(0);
  expect((await getVisit(v.id)).status).toBe('CHECKED_IN');
});

test('a walk-in is in the queue at once with the vitals typed for them', async () => {
  const desk = await reception();
  const body = await add({ chiefComplaint: 'Cough', gender: 'Male', dateOfBirth: '1980-01-01', vitals: { bloodPressure: '130/90', weight: '' } });
  const { appointment } = await ok(desk, 'POST', '/api/appointments', body);
  expect(appointment.tokenNumber).toBeGreaterThan(0);
  expect(await getVisit(appointment.id)).toMatchObject({ status: 'CHECKED_IN', appointmentType: 'OFFLINE', bloodPressure: '130/90', weight: null, source: 'DOCTOR_ADMIN' });
  const { appointments } = await ok(desk, 'GET', `/api/appointments?date=${clinicDate()}`);
  expect(appointments.some((a: { id: string }) => a.id === appointment.id)).toBe(true);
});

test('mobile numbers: every usual way of writing one works, everything else is refused', async () => {
  const desk = await reception();
  const phone = (await newPhone()).slice(3);
  const ids = new Set<string>();
  for (const patientPhone of [phone, `0${phone}`, `+91${phone}`, `91 ${phone}`, `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`, `${phone.slice(0, 5)}-${phone.slice(5)}`]) {
    const { appointment } = await ok(desk, 'POST', '/api/appointments', await add({ patientName: 'Same Person', patientPhone }));
    ids.add((await getVisit(appointment.id)).patientId);
  }
  expect(ids.size, 'all of them are one patient').toBe(1);
  for (const patientPhone of ['', '12345', '1234567890', '5876543210', '0000000000', '98765432101', '+1 415 555 1234', '+44 7911 123456', '987654321', 'phone', '+919876543210123']) {
    await refused(400, /10-digit/, desk, 'POST', '/api/appointments', await add({ patientPhone }));
  }
  await refused(400, /name/, desk, 'POST', '/api/appointments', await add({ patientName: '   ' }));
  await refused(400, /Choose a time/, desk, 'POST', '/api/appointments', await add({ walkIn: false }));
});

test('a staff member’s number cannot be booked as a patient', async () => {
  await refused(400, /staff account/, await reception(), 'POST', '/api/appointments', await add({ patientPhone: '9000000003' }));
});

test('a new number added by two people at once makes one account', async () => {
  const desk = await reception();
  const body = await add();
  const all = await Promise.all([1, 2, 3, 4].map(() => call(desk, 'POST', '/api/appointments', body)));
  expect(all.filter((r) => r.status !== 200).map((r) => r.text)).toEqual([]);
  expect(await db.user.count({ where: { phoneNumber: body.patientPhone } })).toBe(1);
});

test('no-show frees the time, and the next person can have it', async () => {
  const desk = await reception();
  const scheduledAt = await slot();
  const first = await ok(desk, 'POST', '/api/appointments', await add({ walkIn: false, scheduledAt, appointmentType: 'OFFLINE' }));
  await refused(400, /already booked/, desk, 'POST', '/api/appointments', await add({ walkIn: false, scheduledAt, appointmentType: 'OFFLINE' }));
  await ok(desk, 'PATCH', `/api/appointments/${first.appointment.id}`, { status: 'NO_SHOW' });
  await ok(desk, 'POST', '/api/appointments', await add({ walkIn: false, scheduledAt, appointmentType: 'OFFLINE' }));
});

test('two people press different buttons at the same moment: one wins, the other is told', async () => {
  const v = await visit(await patient());
  const [desk, doc] = [await reception(), await doctor()];
  const all = await Promise.all([
    call(desk, 'PATCH', `/api/appointments/${v.id}`, { status: 'NO_SHOW' }),
    call(desk, 'PATCH', `/api/appointments/${v.id}`, { status: 'CANCELLED' }),
    call(doc, 'PATCH', `/api/appointments/${v.id}`, { status: 'COMPLETED' }),
  ]);
  expect(all.filter((r) => r.status === 200)).toHaveLength(1);
  expect(all.filter((r) => r.status !== 200).every((r) => r.status === 400 || r.status === 409)).toBe(true);
});

test('search finds by name, code, family name and mobile, and only that person', async () => {
  const [p, desk] = [await patient(), await reception()];
  const v = await visit(p, { bookedForName: await newName(), relation: 'Child' });
  for (const q of [p.name, p.name.toUpperCase(), v.bookedForName!, v.bookingCode!, `#${v.bookingCode}`, p.phoneNumber.slice(3), p.phoneNumber, `${p.phoneNumber.slice(3, 8)} ${p.phoneNumber.slice(8)}`]) {
    const { appointments } = await ok(desk, 'GET', `/api/appointments?q=${encodeURIComponent(q)}`);
    expect(appointments.map((a: { id: string }) => a.id), q).toEqual([v.id]);
  }
  await refused(400, /Choose a day/, desk, 'GET', '/api/appointments');
});

test('printed marks: each copy on its own, and both reset when the doctor changes the prescription', async () => {
  const [p, desk] = [await patient(), await reception()];
  const rx = await prescription(p, [MEDICINE]);
  const row = () => db.prescription.findUniqueOrThrow({ where: { id: rx.id } });
  await ok(desk, 'POST', `/api/prescriptions/${rx.id}/printed`, { copy: 'full' });
  expect(await row()).toMatchObject({ printedAt: expect.any(Date), medicinesPrintedAt: null });
  await ok(desk, 'POST', `/api/prescriptions/${rx.id}/printed`, { copy: 'medicines' });
  await ok(await doctor(), 'PUT', `/api/appointments/${rx.visit.id}/prescription`, { items: [MEDICINE], issue: true });
  expect(await row()).toMatchObject({ printedAt: null, medicinesPrintedAt: null, revision: 1 });
});

test('patients ahead counts only people waiting on the same day', async () => {
  const [a, b] = [await patient(), await patient()];
  const far = new Date(`${addDays(clinicDate(), 400)}T06:00:00Z`); // a day nobody else uses
  await visit(a, { status: 'CHECKED_IN', tokenNumber: 1, scheduledAt: far });
  await visit(a, { status: 'COMPLETED', tokenNumber: 2, scheduledAt: far });
  await visit(b, { status: 'CHECKED_IN', tokenNumber: 3, scheduledAt: far });
  expect((await ok(b, 'GET', '/api/appointments')).appointments[0].patientsAhead).toBe(1);
  expect((await ok(a, 'GET', '/api/appointments')).appointments.find((v: { tokenNumber: number }) => v.tokenNumber === 1).patientsAhead).toBe(0);
});
