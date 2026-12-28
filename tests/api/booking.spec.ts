import { expect, test } from '@playwright/test';
import { addDays, clinicDate } from '@/lib/clinic-time';
import { call, db, doctor, getVisit, gatewayLink, hold, minutesFromNow, ok, otherDoctor, paidVisit, patient, reception, refused, slot, visit } from '../lib';

const open = async (iso: string, type = 'OFFLINE') =>
  (await ok(null, 'GET', `/api/appointments?slots=true&type=${type}&date=${clinicDate(iso)}`)).slots.find((s: { isoString: string }) => s.isoString === iso)?.available;
const book = async (over: Record<string, unknown> = {}) => ({ scheduledAt: await slot(), appointmentType: 'OFFLINE', payAtClinic: true, ...over });

test('pay at the clinic: booked at once, the time is taken, and the fee is still due', async () => {
  const p = await patient();
  const body = await book({ gender: 'Female', dateOfBirth: '1990-05-01', chiefComplaint: 'Fever' });
  expect(await open(body.scheduledAt)).toBe(true);
  const r = await ok(p, 'POST', '/api/bookings', body);
  expect(r).toMatchObject({ state: 'BOOKED', appointment: { feeDue: true, bookedForName: p.name, meetLink: null, tokenNumber: null } });
  expect(r.appointment.bookingCode).toMatch(/^[A-Z2-9]{7}$/);
  expect(await open(body.scheduledAt)).toBe(false);
  expect(await getVisit(r.appointment.id)).toMatchObject({ status: 'SCHEDULED', gender: 'Female', dateOfBirth: '1990-05-01', chiefComplaint: 'Fever', source: 'WEB', paidAt: null });
});

test('hold, then let go: the time opens again and nothing is booked', async () => {
  const p = await patient();
  const h = await hold(p);
  expect(await open(h.scheduledAt)).toBe(false);
  expect((await ok(p, 'GET', '/api/bookings')).pending.id).toBe(h.id);
  await ok(p, 'DELETE', `/api/bookings/${h.id}`);
  expect(await open(h.scheduledAt)).toBe(true);
  expect((await ok(p, 'GET', '/api/bookings')).pending).toBeNull();
  expect((await ok(p, 'POST', `/api/bookings/${h.id}`, {})).state).toBe('EXPIRED');
  expect(await db.appointment.count({ where: { patientId: p.id } })).toBe(0);
});

test('let go twice, or let go of someone else’s time', async () => {
  const [p, other] = [await patient(), await patient()];
  const h = await hold(p);
  await refused(404, /not found/i, other, 'DELETE', `/api/bookings/${h.id}`);
  await refused(404, /not found/i, other, 'POST', `/api/bookings/${h.id}`, { payAtClinic: true });
  expect(await open(h.scheduledAt)).toBe(false);
  await ok(p, 'DELETE', `/api/bookings/${h.id}`);
  await ok(p, 'DELETE', `/api/bookings/${h.id}`);
});

test('pick one time, then another: only the second is held', async () => {
  const p = await patient();
  const [first, second] = [await hold(p), await hold(p)];
  expect(await open(first.scheduledAt)).toBe(true);
  expect(await open(second.scheduledAt)).toBe(false);
  expect((await ok(p, 'GET', '/api/bookings')).pending.id).toBe(second.id);
});

test('a time for me and a time for my child are held side by side', async () => {
  const p = await patient();
  const [me, child] = [await hold(p), await hold(p, { bookedForName: 'Little One', relation: 'Child' })];
  expect(await open(me.scheduledAt)).toBe(false);
  expect(await open(child.scheduledAt)).toBe(false);
});

test('held time, then “pay at clinic” instead: booked without paying', async () => {
  const p = await patient();
  const h = await hold(p, { bookedForName: 'Grandma', relation: 'Parent', chiefComplaint: 'Knee pain' });
  const r = await ok(p, 'POST', `/api/bookings/${h.id}`, { payAtClinic: true });
  expect(r).toMatchObject({ state: 'BOOKED', appointment: { feeDue: true, bookedForName: 'Grandma' } });
  expect((await getVisit(r.appointment.id)).chiefComplaint).toBe('Knee pain');
  expect((await ok(p, 'GET', '/api/bookings')).pending, 'nothing is left to pay').toBeNull();
  // Pressing it again must not make a second visit.
  expect((await ok(p, 'POST', `/api/bookings/${h.id}`, { payAtClinic: true })).state).toBe('EXPIRED');
  expect(await db.appointment.count({ where: { patientId: p.id } })).toBe(1);
});

test('video calls cannot be booked without paying', async () => {
  const p = await patient();
  await refused(400, /paid online/, p, 'POST', '/api/bookings', await book({ appointmentType: 'ONLINE' }));
  const h = await hold(p, { appointmentType: 'ONLINE' });
  await refused(400, /paid online/, p, 'POST', `/api/bookings/${h.id}`, { payAtClinic: true });
});

test('another person cannot take a held or booked time', async () => {
  const [a, b] = [await patient(), await patient()];
  const h = await hold(a);
  await refused(409, /Someone is paying/, b, 'POST', '/api/bookings', await book({ scheduledAt: h.scheduledAt }));
  await refused(409, /Someone is paying/, b, 'POST', '/api/bookings', { scheduledAt: h.scheduledAt, appointmentType: 'OFFLINE' });
  await refused(409, /Someone is paying/, await reception(), 'POST', '/api/appointments', { patientName: 'X', patientPhone: '9812345678', scheduledAt: h.scheduledAt, appointmentType: 'OFFLINE' });
  await ok(a, 'POST', `/api/bookings/${h.id}`, { payAtClinic: true });
  await refused(400, /already booked/, b, 'POST', '/api/bookings', await book({ scheduledAt: h.scheduledAt }));
});

test('a hold that ran out frees the time for others, and the first person can still finish if nobody took it', async () => {
  const [a, b] = [await patient(), await patient()];
  const [lost, kept] = [await hold(a), await hold(a, { bookedForName: 'Someone Else', relation: 'Other' })];
  await db.bookingRequest.updateMany({ where: { id: { in: [lost.id, kept.id] } }, data: { heldUntil: new Date(Date.now() - 1000) } });
  await ok(b, 'POST', '/api/bookings', await book({ scheduledAt: lost.scheduledAt }));
  await refused(400, /already booked/, a, 'POST', `/api/bookings/${lost.id}`, { payAtClinic: true });
  expect((await ok(a, 'POST', `/api/bookings/${kept.id}`, { payAtClinic: true })).state).toBe('BOOKED');
});

test('times that cannot be booked are refused', async () => {
  const p = await patient();
  const good = await slot();
  for (const [why, scheduledAt, message] of [
    ['missing', undefined, /Choose a time/],
    ['not a time', 'soon', /Invalid/],
    ['yesterday', new Date(Date.now() - 86_400_000).toISOString(), /already passed/],
    ['a minute ago', minutesFromNow(-1).toISOString(), /already passed/],
    ['between two times', new Date(+new Date(good) + 60_000).toISOString(), /not a bookable/],
    ['far beyond any calendar', '+275760-01-01T00:00:00.000Z', /./],
  ] as [string, string | undefined, RegExp][]) {
    for (const payAtClinic of [true, false]) {
      const r = await call(p, 'POST', '/api/bookings', { scheduledAt, appointmentType: 'OFFLINE', payAtClinic });
      expect(r.status, why).toBe(400);
      expect(r.json.error, why).toMatch(message);
    }
  }
  expect(await db.appointment.count({ where: { patientId: p.id } })).toBe(0);
  expect(await db.bookingRequest.count({ where: { patientId: p.id } })).toBe(0);
});

test('dates of birth must be real and not in the future', async () => {
  const p = await patient();
  for (const dateOfBirth of ['tomorrow', '1990-02-30', '1990-13-01', addDays(clinicDate(), 1), '90-01-01']) {
    await refused(400, /date of birth/i, p, 'POST', '/api/bookings', await book({ dateOfBirth }));
    await refused(400, /date of birth/i, await reception(), 'POST', '/api/appointments', { patientName: 'X', patientPhone: '9812345678', walkIn: true, dateOfBirth });
  }
});

test('three unpaid clinic visits are allowed, the fourth is not', async () => {
  const p = await patient();
  for (let i = 0; i < 3; i++) await ok(p, 'POST', '/api/bookings', await book());
  await refused(409, /already have 3/, p, 'POST', '/api/bookings', await book());
  const h = await hold(p);
  await refused(409, /already have 3/, p, 'POST', `/api/bookings/${h.id}`, { payAtClinic: true });
  // Cancelling one makes room again.
  const first = await db.appointment.findFirstOrThrow({ where: { patientId: p.id } });
  await ok(p, 'PATCH', `/api/appointments/${first.id}`, { status: 'CANCELLED' });
  await ok(p, 'POST', '/api/bookings', await book());
});

test('pressing “pay at clinic” six times at once cannot pass the limit of three', async () => {
  const p = await patient();
  const bodies = await Promise.all(Array.from({ length: 6 }, () => book()));
  const all = await Promise.all(bodies.map((b) => call(p, 'POST', '/api/bookings', b)));
  expect(all.every((r) => r.status === 200 || r.status === 409), all.map((r) => r.status).join()).toBe(true);
  expect(await db.appointment.count({ where: { patientId: p.id } })).toBe(3);
});

test('the same button pressed twice at once makes one visit', async () => {
  const p = await patient();
  const body = await book();
  const all = await Promise.all([1, 2, 3].map(() => call(p, 'POST', '/api/bookings', body)));
  expect(all.filter((r) => r.status === 200)).toHaveLength(1);
  expect(all.every((r) => r.status < 500)).toBe(true);
  expect(await db.appointment.count({ where: { patientId: p.id } })).toBe(1);
});

test('eight people press the same time at once: one gets it', async () => {
  const scheduledAt = await slot();
  const people = await Promise.all(Array.from({ length: 8 }, () => patient()));
  const all = await Promise.all(people.map((p, i) => call(p, 'POST', '/api/bookings', { scheduledAt, appointmentType: 'OFFLINE', payAtClinic: i % 2 === 0 })));
  expect(all.filter((r) => r.status === 200)).toHaveLength(1);
  expect(all.filter((r) => ![200, 400, 409].includes(r.status))).toEqual([]);
});

test('ten tries in an hour, then the patient is asked to call', async () => {
  const p = await patient();
  for (let i = 0; i < 10; i++) await hold(p);
  await refused(429, /Too many tries/, p, 'POST', '/api/bookings', { scheduledAt: await slot(), appointmentType: 'OFFLINE' });
});

test('cancel, then book the same time again', async () => {
  const [p, other] = [await patient(), await patient()];
  const body = await book();
  const { appointment } = await ok(p, 'POST', '/api/bookings', body);
  await refused(404, null, other, 'PATCH', `/api/appointments/${appointment.id}`, { status: 'CANCELLED' });
  await ok(p, 'PATCH', `/api/appointments/${appointment.id}`, { status: 'CANCELLED' });
  await refused(400, /no longer be cancelled/, p, 'PATCH', `/api/appointments/${appointment.id}`, { status: 'CANCELLED' });
  expect(await open(body.scheduledAt)).toBe(true);
  await ok(other, 'POST', '/api/bookings', body);
});

test('a patient can only cancel, and only a visit still to come', async () => {
  const p = await patient();
  const v = await visit(p);
  for (const body of [{ status: 'COMPLETED' }, { status: 'NO_SHOW' }, { status: 'SCHEDULED' }, { payment: { amount: 1, method: 'CASH' } }, { doctorNotes: 'x' }, { bloodPressure: '1' }]) {
    await refused(403, /only cancel/, p, 'PATCH', `/api/appointments/${v.id}`, body);
  }
  for (const status of ['CHECKED_IN', 'COMPLETED', 'NO_SHOW', 'CANCELLED']) {
    const w = await visit(p, { status });
    await refused(400, /no longer be cancelled/, p, 'PATCH', `/api/appointments/${w.id}`, { status: 'CANCELLED' });
  }
});

test('booking for family does not rename the account', async () => {
  const p = await patient();
  await ok(p, 'POST', '/api/bookings', await book({ bookedForName: 'Child Name', relation: 'Child' }));
  expect((await db.user.findUniqueOrThrow({ where: { id: p.id } })).name).toBe(p.name);
  expect((await ok(p, 'GET', '/api/appointments')).appointments[0].bookedForName).toBe('Child Name');
});

test('another doctor’s hours are kept to, and no visit runs past closing time', async () => {
  const two = await otherDoctor(); // Mondays, 09:00 to 10:15, 30 minutes each
  let monday = addDays(clinicDate(), 1);
  while (new Date(`${monday}T00:00:00Z`).getUTCDay() !== 1) monday = addDays(monday, 1);
  const times = async (date: string) =>
    (await ok(null, 'GET', `/api/appointments?slots=true&date=${date}&type=OFFLINE&doctorId=${two.doctorId}`)).slots.map((s: { time: string }) => s.time);
  expect(await times(monday)).toEqual(['9:00 AM', '9:30 AM']);
  expect(await times(addDays(monday, 1))).toEqual([]);
  await refused(404, /not found/, null, 'GET', `/api/appointments?slots=true&date=${monday}&doctorId=ghost`);
  await refused(400, /not a bookable/, await patient(), 'POST', '/api/bookings', await book({ doctorId: two.doctorId, scheduledAt: `${monday}T21:30:00.000Z` }));
});

test('leads: an unpaid try becomes a lead, and stops being one after booking', async () => {
  const [p, desk] = [await patient(), await reception()];
  const h = await hold(p, { chiefComplaint: 'Cough' });
  const mine = async () => (await ok(desk, 'GET', '/api/leads')).leads.find((l: { id: string }) => l.id === h.id);
  expect(await mine()).toMatchObject({ state: 'PAYING', patientName: p.name, rupees: 500, past: false });
  await ok(p, 'DELETE', `/api/bookings/${h.id}`);
  expect(await mine()).toMatchObject({ state: 'TO_CALL', chiefComplaint: 'Cough' });
  await ok(desk, 'PATCH', `/api/leads/${h.id}`, { outcome: 'CALL_LATER', note: 'After 5' });
  expect(await mine()).toMatchObject({ state: 'CALL_LATER', note: 'After 5' });
  await ok(desk, 'PATCH', `/api/leads/${h.id}`, { outcome: 'NOT_INTERESTED' });
  expect(await mine(), 'the note stays when only the outcome changes').toMatchObject({ state: 'NOT_INTERESTED', note: 'After 5' });
  await refused(400, /how the call went/, desk, 'PATCH', `/api/leads/${h.id}`, { outcome: 'BOOKED' });
  const { appointment } = await ok(desk, 'POST', `/api/leads/${h.id}/book`, { scheduledAt: h.scheduledAt, appointmentType: 'OFFLINE' });
  expect(await getVisit(appointment.id)).toMatchObject({ chiefComplaint: 'Cough', source: 'DOCTOR_ADMIN', patientId: p.id });
  expect(await mine()).toBeUndefined();
  await refused(409, /already booked/, desk, 'POST', `/api/leads/${h.id}/book`, { scheduledAt: await slot(), appointmentType: 'OFFLINE' });
  await refused(409, /already booked/, desk, 'PATCH', `/api/leads/${h.id}`, { outcome: 'NEW' });
  await refused(409, /already booked/, desk, 'POST', `/api/leads/${h.id}/link`, { scheduledAt: await slot(), appointmentType: 'OFFLINE' });
});

test('leads: a second link switches the first one off, and “not interested” switches off the last', async () => {
  const [p, desk] = [await patient(), await reception()];
  const h = await hold(p);
  const links = () => db.payment.findMany({ where: { requestId: h.id, kind: 'LINK' }, orderBy: { createdAt: 'asc' } });
  const [one, two] = [await slot(), await slot()];
  await ok(desk, 'POST', `/api/leads/${h.id}/link`, { scheduledAt: one, appointmentType: 'OFFLINE' });
  expect(await open(one)).toBe(false);
  await ok(desk, 'POST', `/api/leads/${h.id}/link`, { scheduledAt: two, appointmentType: 'ONLINE' });
  expect(await open(one)).toBe(true);
  expect(await open(two)).toBe(false);
  let [a, b] = await links();
  expect([a.status, b.status]).toEqual(['CLOSED', 'CREATED']);
  expect((await gatewayLink(a.gatewayId)).status).toBe('cancelled');
  await ok(desk, 'PATCH', `/api/leads/${h.id}`, { outcome: 'NOT_INTERESTED' });
  [a, b] = await links();
  expect(b.status).toBe('CLOSED');
  expect(await open(two)).toBe(true);
});

test('leads: a link needs 17 minutes, a real time and a free one', async () => {
  const [p, desk] = [await patient(), await reception()];
  const h = await hold(p);
  const taken = await paidVisit(await patient());
  const link = (scheduledAt: unknown) => [desk, 'POST', `/api/leads/${h.id}/link`, { scheduledAt, appointmentType: 'OFFLINE' }] as const;
  await refused(400, /17 minutes/, ...link(minutesFromNow(10).toISOString()));
  await refused(400, /./, ...link('soon'));
  await refused(400, /./, ...link(null));
  await refused(400, /already booked/, ...link(taken.hold.scheduledAt));
  await refused(400, /Choose a time/, desk, 'POST', `/api/leads/${h.id}/book`, {});
});

test('a lead of one doctor is not open to another', async () => {
  const h = await hold(await patient());
  const two = await otherDoctor();
  await refused(404, null, two, 'POST', `/api/leads/${h.id}/book`, { scheduledAt: await slot() });
  expect((await ok(two, 'GET', '/api/leads')).leads).toEqual([]);
  expect((await ok(await doctor(), 'GET', '/api/leads')).leads.some((l: { id: string }) => l.id === h.id)).toBe(true);
});
