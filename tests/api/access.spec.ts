import { expect, test } from '@playwright/test';
import { BASE, call, chemist, db, doctor, ok, otherDoctor, patient, type Person, prescription, MEDICINE, reception, session, visit } from '../lib';

// Every address of the site's API, and who may use it. Everyone else must be turned away.
const NONE = 'no-such-id';
const D = 'DOCTOR', R = 'RECEPTIONIST', C = 'CHEMIST', P = 'PATIENT';
const ROUTES: [method: string, path: string, allowed: string[]][] = [
  ['GET', '/api/appointments?date=2030-01-01', [D, R, P]],
  ['POST', '/api/appointments', [D, R]],
  ['GET', `/api/appointments/${NONE}`, [D]],
  ['PATCH', `/api/appointments/${NONE}`, [D, R, P]],
  ['POST', '/api/appointments/check-in', [D, R]],
  ['PUT', `/api/appointments/${NONE}/prescription`, [D]],
  ['POST', `/api/appointments/${NONE}/summarize-meet`, [D]],
  ['POST', `/api/appointments/${NONE}/reschedule`, [P]],
  ['GET', '/api/account', [P]],
  ['DELETE', '/api/account', [P]],
  ['GET', '/api/bookings', [P]],
  ['POST', '/api/bookings', [P]],
  ['POST', `/api/bookings/${NONE}`, [P]],
  ['DELETE', `/api/bookings/${NONE}`, [P]],
  ['GET', '/api/leads', [D, R]],
  ['GET', '/api/leads/count', [D, R]],
  ['PATCH', `/api/leads/${NONE}`, [D, R]],
  ['POST', `/api/leads/${NONE}/book`, [D, R]],
  ['POST', `/api/leads/${NONE}/link`, [D, R]],
  ['GET', '/api/patients', [D]],
  ['GET', `/api/patients/${NONE}`, [D]],
  ['GET', `/api/prescriptions/${NONE}/pdf`, [D, R, C, P]],
  ['POST', `/api/prescriptions/${NONE}/printed`, [R]],
  ['GET', '/api/staff', [D]],
  ['POST', '/api/staff', [D]],
  ['DELETE', `/api/staff/${NONE}`, [D]],
  ['PATCH', '/api/doctor/profile', [D, R]],
  ['GET', '/api/doctor/page', [D]],
  ['PATCH', '/api/doctor/page', [D]],
  ['POST', '/api/doctor/entries', [D]],
  ['PATCH', `/api/doctor/entries/${NONE}`, [D]],
  ['DELETE', `/api/doctor/entries/${NONE}`, [D]],
  ['POST', '/api/doctor/images', [D]],
  ['PATCH', `/api/doctor/images/${NONE}`, [D]],
  ['DELETE', `/api/doctor/images/${NONE}`, [D]],
  ['GET', '/api/doctor/earnings', [D]],
  ['GET', '/api/chemist/prescriptions', [C]],
  ['GET', `/api/chemist/prescriptions/${NONE}`, [C]],
  ['POST', `/api/chemist/prescriptions/${NONE}/close`, [C]],
  ['GET', '/api/chemist/sales', [C]],
  ['POST', '/api/chemist/sales', [C]],
  ['DELETE', `/api/chemist/sales/${NONE}`, [C]],
  ['GET', `/api/chemist/sales/${NONE}/pdf`, [C]],
  ['GET', '/api/chemist/stock', [C]],
  ['POST', '/api/chemist/stock', [C]],
  ['PATCH', `/api/chemist/stock/batches/${NONE}`, [C]],
  ['GET', '/api/chemist/shop', [C]],
  ['PUT', '/api/chemist/shop', [C]],
];

for (const [method, path, allowed] of ROUTES) {
  test(`${method} ${path}: only ${allowed.join(', ')}`, async () => {
    const people: Person[] = [await doctor(), await reception(), await chemist(), await patient()];
    const body = method === 'GET' || method === 'DELETE' ? undefined : {};
    expect((await call(null, method, path, body)).status, 'signed out').toBe(401);
    for (const who of people) {
      const { status, text } = await call(who, method, path, body);
      if (allowed.includes(who.role)) {
        expect([401, 403], `${who.role} should be let in: ${text}`).not.toContain(status);
        expect(status, `${who.role}: ${text}`).toBeLessThan(500);
      } else expect(status, `${who.role} should be refused`).toBe(403);
    }
  });
}

test('a forged, expired or empty sign-in cookie is refused', async () => {
  const d = await doctor();
  for (const [why, cookie] of [
    ['signed with another key', await session(d.id, '1h', 'another-secret-another-secret-another')],
    ['expired', await session(d.id, Math.floor(Date.now() / 1000) - 60)],
    ['for a person who does not exist', await session('ghost')],
    ['unsigned', `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: d.id })).toString('base64url')}.`],
    ['nonsense', 'x'],
    ['empty', ''],
  ]) {
    expect((await call({ ...d, cookie }, 'GET', '/api/doctor/earnings')).status, why).toBe(401);
  }
});

test('staff access ends at once when the doctor removes someone', async () => {
  const u = await db.user.create({ data: { name: 'Leaving Soon', phoneNumber: `+917${Date.now().toString().slice(-9)}`, role: 'RECEPTIONIST' } });
  const them: Person = { ...u, cookie: await session(u.id) };
  await ok(them, 'GET', '/api/leads');
  await ok(await doctor(), 'DELETE', `/api/staff/${u.id}`);
  expect((await call(them, 'GET', '/api/leads')).status).toBe(403);
});

test('a patient never sees or changes another patient’s things', async () => {
  const [mine, other] = [await patient(), await patient()];
  const v = await visit(mine);
  const rx = await prescription(mine, [MEDICINE]);
  const image = `/api/prescriptions/${rx.id}/pdf`;
  expect((await call(other, 'PATCH', `/api/appointments/${v.id}`, { status: 'CANCELLED' })).status).toBe(404);
  expect((await call(other, 'GET', image)).status).toBe(404);
  expect((await call(other, 'GET', `${image}?copy=medicines`)).status).toBe(404);
  expect((await call(mine, 'GET', image)).status).toBe(200);
  const list = await ok(other, 'GET', `/api/appointments?date=2030-01-01&q=${encodeURIComponent(mine.name)}`);
  expect(list.appointments).toEqual([]);
});

test('one doctor never sees another doctor’s patients', async () => {
  const [p, two] = [await patient(), await otherDoctor()];
  const rx = await prescription(p, [MEDICINE]);
  const id = rx.visit.id;
  for (const [method, path, body] of [
    ['GET', `/api/appointments/${id}`],
    ['PATCH', `/api/appointments/${id}`, { doctorNotes: 'x' }],
    ['PUT', `/api/appointments/${id}/prescription`, { items: [MEDICINE] }],
    ['POST', `/api/appointments/${id}/summarize-meet`, { transcript: 'x' }],
    ['GET', `/api/patients/${p.id}`],
    ['GET', `/api/prescriptions/${rx.id}/pdf`],
  ] as [string, string, unknown?][]) {
    expect((await call(two, method, path, body)).status, `${method} ${path}`).toBe(404);
  }
  expect((await ok(two, 'GET', '/api/patients')).patients).toEqual([]);
});

test('reception never receives notes, drafts or summaries', async () => {
  const p = await patient();
  const v = await visit(p, { doctorNotes: 'SECRET-NOTE', aiSymptomSummary: 'SECRET-SUMMARY' });
  await ok(await doctor(), 'PUT', `/api/appointments/${v.id}/prescription`, { diagnosis: 'SECRET-DIAGNOSIS', items: [] });
  const seen = await call(await reception(), 'GET', `/api/appointments?q=${encodeURIComponent(p.name)}`);
  expect(seen.json.appointments).toHaveLength(1);
  expect(seen.json.appointments[0].prescription).toBeNull();
  expect(seen.text).not.toContain('SECRET');
  const own = await call(p, 'GET', '/api/appointments');
  expect(own.json.appointments[0].prescription).toBeNull();
  expect(own.text).not.toContain('SECRET');
});

test('the chemist never receives anything clinical', async () => {
  const p = await patient();
  const v = await visit(p, { doctorNotes: 'SECRET-NOTE', chiefComplaint: 'SECRET-REASON' });
  const { prescription: rx } = await ok(await doctor(), 'PUT', `/api/appointments/${v.id}/prescription`, {
    complaints: 'SECRET-C', diagnosis: 'SECRET-D', investigations: 'SECRET-T', advice: 'SECRET-A', items: [MEDICINE], issue: true,
  });
  const c = await chemist();
  for (const path of ['/api/chemist/prescriptions', `/api/chemist/prescriptions/${rx.id}`, `/api/chemist/prescriptions?q=${encodeURIComponent(p.name)}`]) {
    const r = await call(c, 'GET', path);
    expect(r.text).toContain(p.name);
    expect(r.text).not.toContain('SECRET');
  }
  expect((await call(c, 'GET', `/api/prescriptions/${rx.id}/pdf`)).status, 'the full prescription').toBe(404);
  expect((await call(c, 'GET', `/api/prescriptions/${rx.id}/pdf?copy=medicines`)).status, 'the medicines copy').toBe(200);
});

test('the public doctor details do not include the doctor’s own mobile number', async () => {
  const r = await call(null, 'GET', '/api/doctor/profile');
  expect(r.status).toBe(200);
  expect(r.text).not.toContain((await doctor()).phoneNumber.slice(-10));
});

test('assistants and Razorpay need their own secrets', async () => {
  for (const [path, header] of [
    ['/api/voice/tools', 'x-vapi-secret'],
    ['/api/webhooks/razorpay', 'x-razorpay-signature'],
  ]) {
    expect((await call(null, 'POST', path, {})).status).toBe(401);
    expect((await call(null, 'POST', path, {}, { [header]: 'wrong' })).status).toBe(401);
  }
  expect((await call(null, 'POST', '/api/webhooks/whatsapp', { entry: [] })).status).toBe(401);
  expect((await fetch(`${BASE}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=&hub.challenge=1`)).status).toBe(403);
});
