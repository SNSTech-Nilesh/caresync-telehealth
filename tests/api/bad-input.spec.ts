import { expect, test } from '@playwright/test';
import { call, chemist, db, doctor, hold, MEDICINE, patient, type Person, prescription, reception, stock, newMedicine, visit } from '../lib';

// Whatever is sent, the site must answer with a readable message and never break.
const BODIES: [string, string][] = [
  ['nothing', ''],
  ['broken JSON', '{"a":'],
  ['null', 'null'],
  ['a list', '[]'],
  ['a number', '5'],
  ['a word', '"hello"'],
  ['an empty object', '{}'],
  ['wrong kinds of values', JSON.stringify(Object.fromEntries(['scheduledAt', 'patientPhone', 'patientName', 'appointmentId', 'bookingCode', 'status', 'payment', 'items', 'lines', 'outcome', 'note', 'name', 'phone', 'role', 'kind', 'title', 'caption', 'quantity', 'was', 'fullName', 'consultationFee', 'doctorId', 'bookedForName', 'gender', 'dateOfBirth', 'vitals', 'form', 'expiry', 'prescriptionId', 'paymentMethod', 'practisingSince'].map((k) => [k, { a: [1] }])))],
  ['hidden zero characters', JSON.stringify({ patientName: 'A\u0000B', patientPhone: '9876543210', walkIn: true, name: 'A\u0000B', phone: '9876543211', note: '\u0000', outcome: 'CALL_LATER', doctorNotes: 'A\u0000', title: 'A\u0000', kind: 'AWARD', caption: '\u0000x', bio: 'x\u0000', languages: '\u0000', items: [{ name: 'A\u0000', frequency: '1-0-1' }], chiefComplaint: '\u0000' })],
];

type Target = (who: { d: Person; r: Person; c: Person; p: Person }) => Promise<[Person | null, string, string]>;
const TARGETS: Record<string, Target> = {
  'adding a patient': async ({ r }) => [r, 'POST', '/api/appointments'],
  'changing a visit': async ({ r, p }) => [r, 'PATCH', `/api/appointments/${(await visit(p)).id}`],
  'the doctor changing a visit': async ({ d, p }) => [d, 'PATCH', `/api/appointments/${(await visit(p)).id}`],
  'a patient cancelling': async ({ p }) => [p, 'PATCH', `/api/appointments/${(await visit(p)).id}`],
  'checking in': async ({ r }) => [r, 'POST', '/api/appointments/check-in'],
  'saving a prescription': async ({ d, p }) => [d, 'PUT', `/api/appointments/${(await visit(p)).id}/prescription`],
  'summarising a call': async ({ d, p }) => [d, 'POST', `/api/appointments/${(await visit(p)).id}/summarize-meet`],
  'booking': async ({ p }) => [p, 'POST', '/api/bookings'],
  'checking a payment': async ({ p }) => [p, 'POST', `/api/bookings/${(await hold(p)).id}`],
  'noting a call': async ({ r, p }) => [r, 'PATCH', `/api/leads/${(await hold(p)).id}`],
  'booking a lead': async ({ r, p }) => [r, 'POST', `/api/leads/${(await hold(p)).id}/book`],
  'sending a link': async ({ r, p }) => [r, 'POST', `/api/leads/${(await hold(p)).id}/link`],
  'marking as printed': async ({ r, p }) => [r, 'POST', `/api/prescriptions/${(await prescription(p, [MEDICINE])).id}/printed`],
  'adding staff': async ({ d }) => [d, 'POST', '/api/staff'],
  'pausing bookings': async ({ r }) => [r, 'PATCH', '/api/doctor/profile'],
  'the public page': async ({ d }) => [d, 'PATCH', '/api/doctor/page'],
  'adding an entry': async ({ d }) => [d, 'POST', '/api/doctor/entries'],
  'changing an entry': async ({ d }) => [d, 'PATCH', `/api/doctor/entries/${(await db.doctorEntry.create({ data: { doctorId: d.doctorId!, kind: 'AWARD', title: 'Bad input check' } })).id}`],
  'a picture': async ({ d }) => [d, 'POST', '/api/doctor/images'],
  'a caption': async ({ d }) => [d, 'PATCH', '/api/doctor/images/none'],
  'a sale': async ({ c }) => [c, 'POST', '/api/chemist/sales'],
  'closing a prescription': async ({ c, p }) => [c, 'POST', `/api/chemist/prescriptions/${(await prescription(p, [MEDICINE])).id}/close`],
  'adding stock': async ({ c }) => [c, 'POST', '/api/chemist/stock'],
  'counting stock': async ({ c }) => [c, 'PATCH', `/api/chemist/stock/batches/${(await stock(await newMedicine())).batches[0].id}`],
  'signing in': async () => [null, 'POST', '/api/auth/session'],
  'signing up': async () => [null, 'POST', '/api/auth/signup'],
};

for (const [name, target] of Object.entries(TARGETS)) {
  test(`${name} survives every kind of broken request`, async () => {
    const who = { d: await doctor(), r: await reception(), c: await chemist(), p: await patient() };
    const [as, method, path] = await target(who);
    for (const [what, body] of BODIES) {
      const { firebaseToken } = await import('../lib');
      const auth: Record<string, string> = as ? {} : { authorization: `Bearer ${await firebaseToken(who.p.phoneNumber)}` };
      const r = await call(as, method, path, body, auth);
      expect.soft(r.status, `${what}: ${r.text.slice(0, 160)}`).toBeLessThan(500);
      if (r.status >= 400) expect.soft(typeof r.json?.error, `${what} gives a message`).toBe('string');
    }
  });
}

const DATES = ['2026-13-45', '2026-02-30', '0000-00-00', '9999-99-99', '0000-01-01', 'today', '', '2026-1-1', '2026-01-01T00:00', "'; DROP TABLE x;--", '%00'];
test('impossible dates and months never break a list', async () => {
  const [d, r, c] = [await doctor(), await reception(), await chemist()];
  for (const date of DATES) {
    const q = date === '%00' ? date : encodeURIComponent(date);
    for (const [who, path] of [
      [r, `/api/appointments?date=${q}`],
      [null, `/api/appointments?slots=true&date=${q}&type=OFFLINE`],
      [c, `/api/chemist/prescriptions?date=${q}`],
      [c, `/api/chemist/sales?date=${q}`],
      [d, `/api/doctor/earnings?month=${q}`],
      [d, `/api/doctor/earnings?month=${encodeURIComponent(date.slice(0, 7))}`],
    ] as [Person | null, string][]) {
      const res = await call(who, 'GET', path);
      expect.soft(res.status, `${path}: ${res.text.slice(0, 120)}`).toBeLessThan(500);
    }
  }
  const nextWeek = await call(r, 'GET', '/api/appointments?date=2026-02-30');
  expect(nextWeek.status, '30 February is not a day').toBe(400);
});

test('strange search words never break a list', async () => {
  const [d, r, c] = [await doctor(), await reception(), await chemist()];
  for (const q of ['%', '_', '\\', "O'Brien", '"', '#', '#####', '%00', '💊', '9'.repeat(400), 'RX-99999999999', 'rx', '-', '+91', '();']) {
    const e = q === '%00' ? q : encodeURIComponent(q);
    for (const [who, path] of [
      [d, `/api/patients?q=${e}`],
      [r, `/api/appointments?q=${e}`],
      [c, `/api/chemist/prescriptions?q=${e}`],
    ] as [Person, string][]) {
      const res = await call(who, 'GET', path);
      expect.soft(res.status, `${path.slice(0, 60)}: ${res.text.slice(0, 120)}`).toBeLessThan(500);
    }
  }
});

test('ids that do not exist, or are not ids, answer “not found”', async () => {
  const [d, r, c, p] = [await doctor(), await reception(), await chemist(), await patient()];
  for (const id of ['x', '00000000-0000-0000-0000-000000000000', '%00', '%27', '..%2F..', 'a'.repeat(3000)]) {
    for (const [who, method, path, body] of [
      [d, 'GET', `/api/appointments/${id}`],
      [r, 'PATCH', `/api/appointments/${id}`, { status: 'CANCELLED' }],
      [d, 'GET', `/api/patients/${id}`],
      [p, 'POST', `/api/bookings/${id}`, {}],
      [c, 'GET', `/api/chemist/prescriptions/${id}`],
      [c, 'DELETE', `/api/chemist/sales/${id}`],
      [d, 'DELETE', `/api/staff/${id}`],
      [d, 'DELETE', `/api/doctor/entries/${id}`],
      [p, 'GET', `/api/prescriptions/${id}/pdf`],
      [null, 'GET', `/api/images/${id}`],
    ] as [Person | null, string, string, unknown?][]) {
      const res = await call(who, method, path, body);
      expect.soft([400, 404], `${method} ${path.slice(0, 70)} gave ${res.status}`).toContain(res.status);
    }
  }
});

test('ids sent as database commands are not obeyed', async () => {
  const p = await patient();
  const v = await visit(p);
  const r = await call(await reception(), 'POST', '/api/appointments/check-in', { appointmentId: { not: 'x' } });
  expect(r.status).toBe(400);
  expect((await db.appointment.findUniqueOrThrow({ where: { id: v.id } })).status).toBe('SCHEDULED');
});
