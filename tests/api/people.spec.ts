import { expect, test } from '@playwright/test';
import { call, chemist, db, doctor, firebaseToken, newPhone, ok, otherDoctor, patient, reception, refused, session, slot, visit, type Person } from '../lib';

const signIn = async (phone: string | undefined, role?: string, token?: string) =>
  call(null, 'POST', '/api/auth/session', role ? { role } : {}, { authorization: `Bearer ${token ?? (await firebaseToken(phone))}` });
const signUp = async (phone: string, body: unknown) => call(null, 'POST', '/api/auth/signup', body, { authorization: `Bearer ${await firebaseToken(phone)}` });

test('sign in at the right door, and be turned away at every wrong one', async () => {
  const people = { PATIENT: await patient(), DOCTOR: await doctor(), RECEPTIONIST: await reception(), CHEMIST: await chemist() };
  for (const [role, who] of Object.entries(people)) {
    for (const door of Object.keys(people)) {
      const r = await signIn(who.phoneNumber, door);
      expect(r.status, `${role} at the ${door} door`).toBe(role === door ? 200 : 403);
      expect(Boolean(r.headers.get('set-cookie')), 'a cookie only when it works').toBe(role === door);
      if (role === door) {
        expect(r.json.user).toMatchObject({ id: who.id, role });
        expect(r.headers.get('set-cookie')).toMatch(/HttpOnly/i);
      }
    }
  }
  expect((await signIn(people.PATIENT.phoneNumber, 'ADMIN')).status).toBe(400);
});

test('sign-in proofs that are not real are refused', async () => {
  const { phoneNumber } = await doctor();
  for (const [why, token] of [
    ['expired', await firebaseToken(phoneNumber, { exp: Math.floor(Date.now() / 1000) - 10 })],
    ['made for another app', await firebaseToken(phoneNumber, { aud: 'other-app' })],
    ['from someone else', await firebaseToken(phoneNumber, { iss: 'https://example.com' })],
    ['without a phone number', await firebaseToken(undefined)],
    ['our own cookie', await session((await doctor()).id)],
    ['nonsense', 'abc'],
  ]) {
    expect((await signIn(phoneNumber, 'DOCTOR', token)).status, why).toBe(401);
    expect((await call(null, 'POST', '/api/auth/signup', { name: 'X' }, { authorization: `Bearer ${token}` })).status, why).toBe(401);
  }
  expect((await call(null, 'POST', '/api/auth/session', { role: 'DOCTOR' })).status).toBe(401);
});

test('unknown number: sign in says so, then the same proof creates the account once', async () => {
  const phone = await newPhone();
  expect((await signIn(phone, 'PATIENT')).json).toMatchObject({ registrationRequired: true });
  for (const name of ['', '   ', null, 5, {}, []]) expect((await signUp(phone, { name })).status, JSON.stringify(name)).toBe(400);
  for (const role of ['DOCTOR', 'RECEPTIONIST', 'CHEMIST']) expect((await signUp(phone, { name: 'X', role })).status, role).toBe(403);
  expect(await db.user.count({ where: { phoneNumber: phone } })).toBe(0);
  const both = await Promise.all([signUp(phone, { name: ' New Person ' }), signUp(phone, { name: 'New Person' })]);
  expect(both.map((r) => r.status)).toEqual([200, 200]);
  expect(await db.user.findMany({ where: { phoneNumber: phone }, select: { name: true, role: true } })).toEqual([{ name: 'New Person', role: 'PATIENT' }]);
  expect((await signIn(phone, 'PATIENT')).status).toBe(200);
});

test('a very long name is cut, not stored whole', async () => {
  const phone = await newPhone();
  await signUp(phone, { name: 'N'.repeat(50_000) });
  expect((await db.user.findUniqueOrThrow({ where: { phoneNumber: phone } })).name.length).toBeLessThanOrEqual(200);
});

test('staff cannot sign up as patients with a staff number', async () => {
  expect((await signUp((await reception()).phoneNumber, { name: 'Sneaky' })).status).toBe(403);
  expect((await db.user.findUniqueOrThrow({ where: { id: (await reception()).id } })).name).toBe('Front Desk');
});

test('sign out clears the cookie', async () => {
  const r = await call(await patient(), 'POST', '/api/auth/logout');
  expect(r.headers.get('set-cookie')).toMatch(/caresync_session=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i);
});

test('add staff, remove, add again in the other role', async () => {
  const d = await doctor();
  const phone = (await newPhone()).slice(3);
  const add = (body: unknown) => call(d, 'POST', '/api/staff', body);
  const { member } = (await add({ name: 'Sunita', phone, role: 'RECEPTIONIST' })).json;
  expect((await signIn(`+91${phone}`, 'RECEPTIONIST')).status).toBe(200);
  await refused(400, /already has access/, d, 'POST', '/api/staff', { name: 'Again', phone, role: 'CHEMIST' });
  await ok(d, 'DELETE', `/api/staff/${member.id}`);
  await refused(404, /not found/i, d, 'DELETE', `/api/staff/${member.id}`);
  expect((await signIn(`+91${phone}`, 'RECEPTIONIST')).status).toBe(403);
  expect((await add({ name: 'Sunita B', phone: `+91 ${phone}`, role: 'CHEMIST' })).json.member).toMatchObject({ id: member.id, name: 'Sunita B', role: 'CHEMIST' });
  expect((await signIn(`+91${phone}`, 'CHEMIST')).status).toBe(200);
});

test('staff that cannot be added', async () => {
  const d = await doctor();
  const withVisits = await patient();
  await visit(withVisits);
  const fresh = await newPhone();
  for (const [body, message] of [
    [{ name: '', phone: fresh }, /name/],
    [{ name: 'A', phone: '123' }, /10-digit/],
    [{ name: 'A', phone: '1234567890' }, /10-digit/],
    [{ name: 'A', phone: fresh, role: 'DOCTOR' }, /reception or chemist/],
    [{ name: 'A', phone: fresh, role: 'PATIENT' }, /reception or chemist/],
    [{ name: 'A', phone: d.phoneNumber }, /doctor account/],
    [{ name: 'A', phone: withVisits.phoneNumber }, /patient with visits/],
  ] as [unknown, RegExp][]) await refused(400, message, d, 'POST', '/api/staff', body);
  await refused(404, null, d, 'DELETE', `/api/staff/${d.id}`);
  await refused(404, null, d, 'DELETE', `/api/staff/${withVisits.id}`);
});

test('the same staff member added twice at once: one account, no crash', async () => {
  const phone = await newPhone();
  const all = await Promise.all([1, 2, 3].map(async () => call(await doctor(), 'POST', '/api/staff', { name: 'Twice', phone, role: 'CHEMIST' })));
  expect(all.filter((r) => r.status === 200).length).toBeGreaterThan(0);
  expect(all.every((r) => r.status < 500)).toBe(true);
  expect(await db.user.count({ where: { phoneNumber: phone } })).toBe(1);
});

test('someone holding an unpaid time cannot be turned into staff', async () => {
  // Their booking would be left behind, and they could no longer pay for it.
  const p = await patient();
  await ok(p, 'POST', '/api/bookings', { scheduledAt: await slot(), appointmentType: 'OFFLINE' });
  await refused(400, /patient/, await doctor(), 'POST', '/api/staff', { name: 'A', phone: p.phoneNumber });
});

test('the doctor’s patient search: name, family name and part of a number', async () => {
  const [d, p] = [await doctor(), await patient()];
  await visit(p, { status: 'COMPLETED' });
  const kin = `Kin ${p.name.split(' ')[1]}`;
  await visit(p, { bookedForName: kin, relation: 'Child' });
  for (const q of [p.name, kin.toLowerCase(), p.phoneNumber.slice(-7), p.phoneNumber]) {
    const { patients } = await ok(d, 'GET', `/api/patients?q=${encodeURIComponent(q)}`);
    expect(patients.find((x: Person) => x.id === p.id), q).toMatchObject({ visits: 1, family: [kin] });
  }
  expect((await ok(d, 'GET', '/api/patients?q=zzzznobody')).patients).toEqual([]);
});

test('each doctor sees and saves their own details, never another doctor’s', async () => {
  const [one, two] = [await doctor(), await otherDoctor()];
  expect((await ok(two, 'GET', '/api/doctor/profile')).profile).toMatchObject({ id: two.doctorId, fullName: 'Dr Second' });
  const saved = await ok(two, 'PATCH', '/api/doctor/profile', { fullName: 'Dr Second Changed', consultationFee: 900 });
  expect(saved.profile).toMatchObject({ id: two.doctorId, fullName: 'Dr Second Changed', consultationFee: 900 });
  expect((await ok(one, 'GET', '/api/doctor/profile')).profile).toMatchObject({ id: one.doctorId, fullName: 'Dr Meera Iyer', consultationFee: 500 });
  expect((await ok(null, 'GET', '/api/doctor/profile')).profile.id, 'the website keeps the clinic’s first doctor').toBe(one.doctorId);
});

test('an empty or impossible fee is refused, so visits never become free by accident', async () => {
  const two = await otherDoctor();
  for (const consultationFee of ['', ' ', null, true, [], {}, -1, 99.5, 'abc', 5_000_000]) {
    await refused(400, /valid consultation fee/, two, 'PATCH', '/api/doctor/profile', { consultationFee });
  }
  for (const key of ['fullName', 'specialization', 'clinicAddress']) await refused(400, /cannot be empty/, two, 'PATCH', '/api/doctor/profile', { [key]: '  ' });
});
