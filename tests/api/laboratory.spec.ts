import { expect, test } from '@playwright/test';
import { clinicDate } from '@/lib/clinic-time';
import { call, db, doctor, newName, newPhone, ok, otherDoctor, patient, refused, reception, session, visit, type Person } from '../lib';

/* Helpers: each test makes its own labs, patients and prescriptions, so tests can run side by side. */

const PDF_BYTES = Buffer.from('%PDF-1.4\n% a report\n');
const file = (data: Uint8Array | Buffer, name = 'report.pdf', type = 'application/pdf') => {
  const f = new FormData();
  f.set('file', new File([new Uint8Array(data)], name, { type }));
  return f;
};
/** A test name with no commas, so it reads as one test on a prescription. */
const testName = async (label = 'Panel') => `${label} ${(await newName()).split(' ')[1]}`;

async function asStaff(id: string, role: string, phoneNumber: string, name: string): Promise<Person> {
  return { id, name, phoneNumber, role, cookie: await session(id) };
}

async function makeLab(tests: string[], over: Record<string, unknown> = {}) {
  const phoneNumber = await newPhone();
  const name = `Lab ${await newName()}`;
  const r = await ok(await doctor(), 'POST', '/api/labs', { name, address: '4 Test Road', phone: '080 2222 2222', mobile: phoneNumber, tests, ...over });
  const user = await db.user.findUniqueOrThrow({ where: { phoneNumber } });
  return { lab: r.lab as { id: string; name: string; tests: string[]; mobile: string; phone: string }, user: await asStaff(user.id, 'LAB', phoneNumber, user.name) };
}

/** A visit the patient attended, with a prescription the doctor has issued for these tests. */
async function issued(investigations: string, p?: Person) {
  const pat = p ?? (await patient());
  const v = await visit(pat, { status: 'CHECKED_IN', tokenNumber: 500 });
  const { prescription } = await ok(await doctor(), 'PUT', `/api/appointments/${v.id}/prescription`, {
    items: [{ name: 'Tab. Paracetamol 500 mg', frequency: '1-0-1', timing: 'After food', duration: '5 days' }],
    investigations,
    complaints: 'Cough',
    diagnosis: 'Fever',
    issue: true,
  });
  return { patient: pat, visit: v, rxId: prescription.id as string };
}

const sendTo = async (rxId: string, routes: { testName: string; labId: string }[]) => ok(await reception(), 'POST', `/api/prescriptions/${rxId}/lab-orders`, { routes });
const orderOf = (rxId: string, name: string) => db.labOrder.findUniqueOrThrow({ where: { prescriptionId_testName: { prescriptionId: rxId, testName: name } } });
const stageOf = async (id: string) => (await db.labOrder.findUniqueOrThrow({ where: { id } })).status;

/* Doctors set up laboratories */

test.describe('doctors set up laboratories', () => {
  test('a doctor adds a laboratory with its tests and the mobile number it signs in with', async () => {
    const mobile = await newPhone();
    const tests = [await testName('CBC'), await testName('Lipid')];
    const r = await ok(await doctor(), 'POST', '/api/labs', { name: 'Valid Lab', address: 'Main road', phone: '080 3333 3333', mobile, tests });
    expect(r.lab).toMatchObject({ name: 'Valid Lab', address: 'Main road', phone: '080 3333 3333', mobile, tests: [...tests].sort() });
    const user = await db.user.findUniqueOrThrow({ where: { phoneNumber: mobile }, include: { lab: true } });
    expect(user.role).toBe('LAB');
    expect(user.lab?.id).toBe(r.lab.id);
  });

  test('adding a laboratory checks the name, the mobile number and that a test is given', async () => {
    const d = await doctor();
    const mobile = await newPhone();
    await refused(400, /Enter the laboratory/, d, 'POST', '/api/labs', { name: '  ', mobile, tests: ['CBC'] });
    await refused(400, /10-digit mobile/, d, 'POST', '/api/labs', { name: 'No Number', mobile: '12345', tests: ['CBC'] });
    await refused(400, /at least one test/, d, 'POST', '/api/labs', { name: 'No Tests', mobile, tests: [] });
    await refused(400, /at least one test/, d, 'POST', '/api/labs', { name: 'Blank Tests', mobile, tests: ['   ', ''] });
  });

  test('a number that already belongs to a doctor or staff member cannot become a laboratory', async () => {
    const d = await doctor();
    await refused(400, /doctor account/, d, 'POST', '/api/labs', { name: 'Clash', mobile: '+919000000001', tests: ['CBC'] });
    await refused(400, /already has staff access/, d, 'POST', '/api/labs', { name: 'Clash', mobile: '+919000000002', tests: ['CBC'] });
    await refused(400, /already has staff access/, d, 'POST', '/api/labs', { name: 'Clash', mobile: '+919000000003', tests: ['CBC'] });
  });

  test('a patient with visits cannot be turned into a laboratory, and a patient with none can, then goes back when removed', async () => {
    const d = await doctor();
    const withVisits = await patient();
    await visit(withVisits);
    await refused(400, /patient with visits/, d, 'POST', '/api/labs', { name: 'Visits', mobile: withVisits.phoneNumber, tests: ['CBC'] });

    const quiet = await patient();
    const made = await ok(d, 'POST', '/api/labs', { name: 'Quiet Lab', mobile: quiet.phoneNumber, tests: ['CBC'] });
    expect((await db.user.findUniqueOrThrow({ where: { id: quiet.id } })).role).toBe('LAB');
    await ok(d, 'DELETE', `/api/labs/${made.lab.id}`);
    expect((await db.user.findUniqueOrThrow({ where: { id: quiet.id } })).role).toBe('PATIENT');
  });

  test('a laboratory can be renamed and its test list is replaced as a whole', async () => {
    const [a, b, c] = [await testName('A'), await testName('B'), await testName('C')];
    const { lab } = await makeLab([a, b]);
    const r = await ok(await doctor(), 'PATCH', `/api/labs/${lab.id}`, { name: 'Renamed Lab', tests: [c] });
    expect(r.lab).toMatchObject({ name: 'Renamed Lab', tests: [c] });
    expect(await db.labTest.count({ where: { labId: lab.id } })).toBe(1);
    await refused(400, /at least one test/, await doctor(), 'PATCH', `/api/labs/${lab.id}`, { tests: [] });
    await refused(400, /Enter the laboratory/, await doctor(), 'PATCH', `/api/labs/${lab.id}`, { name: '' });
  });

  test('a laboratory that has been sent tests cannot be removed', async () => {
    const t = await testName();
    const { lab } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    await refused(409, /cannot be removed/, await doctor(), 'DELETE', `/api/labs/${lab.id}`);
    expect(await db.lab.findUnique({ where: { id: lab.id } })).not.toBeNull();
  });

  test('an unknown laboratory is reported as not found', async () => {
    await refused(404, /not found/, await doctor(), 'DELETE', '/api/labs/no-such-lab');
    await refused(404, /not found/, await doctor(), 'PATCH', '/api/labs/no-such-lab', { name: 'Nobody' });
  });

  test('only the doctor manages laboratories', async () => {
    const { lab, user } = await makeLab([await testName()]);
    const [p, r] = [await patient(), await reception()];
    for (const who of [user, p, r]) {
      await refused(403, /does not have access/, who, 'GET', '/api/labs');
      await refused(403, /does not have access/, who, 'POST', '/api/labs', { name: 'x', mobile: await newPhone(), tests: ['CBC'] });
      await refused(403, /does not have access/, who, 'PATCH', `/api/labs/${lab.id}`, { name: 'x' });
      await refused(403, /does not have access/, who, 'DELETE', `/api/labs/${lab.id}`);
    }
    expect((await ok(await doctor(), 'GET', '/api/labs')).labs.map((l: { id: string }) => l.id)).toContain(lab.id);
  });
});

/* A laboratory keeps its own price list and details */

test.describe('a laboratory keeps its price list and details', () => {
  test('a test is added with its price in rupees and the hours it takes', async () => {
    const { user } = await makeLab([await testName()]);
    const name = await testName('Added');
    const { test } = await ok(user, 'POST', '/api/lab/tests', { testName: name, price: '450', turnaroundHours: 24 });
    expect(test).toMatchObject({ testName: name, price: 45000, turnaroundHours: 24 });
  });

  test('a test cannot be added twice, and blank price and hours mean none', async () => {
    const t = await testName();
    const { user } = await makeLab([t]);
    await refused(400, /already on your list/, user, 'POST', '/api/lab/tests', { testName: t });
    await refused(400, /Enter the test’s name/, user, 'POST', '/api/lab/tests', { testName: '   ' });
    const { test } = await ok(user, 'POST', '/api/lab/tests', { testName: await testName('Blank'), price: '', turnaroundHours: '' });
    expect(test).toMatchObject({ price: null, turnaroundHours: null });
  });

  test('prices and hours are checked before they are saved', async () => {
    const { user } = await makeLab([await testName()]);
    await refused(400, /price in rupees/, user, 'POST', '/api/lab/tests', { testName: await testName('P1'), price: 'abc' });
    await refused(400, /price in rupees/, user, 'POST', '/api/lab/tests', { testName: await testName('P2'), price: -5 });
    await refused(400, /whole number/, user, 'POST', '/api/lab/tests', { testName: await testName('H1'), turnaroundHours: 0 });
    await refused(400, /whole number/, user, 'POST', '/api/lab/tests', { testName: await testName('H2'), turnaroundHours: 1.5 });
    await refused(400, /whole number/, user, 'POST', '/api/lab/tests', { testName: await testName('H3'), turnaroundHours: 24 * 60 + 1 });
  });

  test('a lab can change its own test’s price and hours, but not another lab’s', async () => {
    const t = await testName();
    const { user: mine } = await makeLab([t]);
    const { user: theirs } = await makeLab([await testName()]);
    const mineRow = await db.labTest.findFirstOrThrow({ where: { testName: t, lab: { userId: mine.id } } });
    await ok(mine, 'PATCH', `/api/lab/tests/${mineRow.id}`, { price: '999', turnaroundHours: 48 });
    expect(await db.labTest.findUniqueOrThrow({ where: { id: mineRow.id } })).toMatchObject({ price: 99900, turnaroundHours: 48 });
    await refused(404, /not found/, theirs, 'PATCH', `/api/lab/tests/${mineRow.id}`, { price: '1' });
    await refused(404, /not found/, theirs, 'DELETE', `/api/lab/tests/${mineRow.id}`);
  });

  test('a test can be taken off the list, and the list shows only this lab’s tests', async () => {
    const t = await testName();
    const { user } = await makeLab([t]);
    const { user: other } = await makeLab([await testName()]);
    const row = await db.labTest.findFirstOrThrow({ where: { testName: t, lab: { userId: user.id } } });
    const mineBefore = (await ok(user, 'GET', '/api/lab/tests')).tests.map((x: { testName: string }) => x.testName);
    expect(mineBefore).toEqual([t]);
    expect((await ok(other, 'GET', '/api/lab/tests')).tests.map((x: { testName: string }) => x.testName)).not.toContain(t);
    await ok(user, 'DELETE', `/api/lab/tests/${row.id}`);
    expect((await ok(user, 'GET', '/api/lab/tests')).tests).toEqual([]);
  });

  test('a lab profile can be read and saved, and an empty name is refused', async () => {
    const { user } = await makeLab([await testName()]);
    const before = await ok(user, 'GET', '/api/lab/profile');
    expect(before.profile).toMatchObject({ address: '4 Test Road', phone: '080 2222 2222' });
    await ok(user, 'PATCH', '/api/lab/profile', { name: 'Profile Renamed', address: '9 New Road', phone: '' });
    const after = await ok(user, 'GET', '/api/lab/profile');
    expect(after.profile).toMatchObject({ name: 'Profile Renamed', address: '9 New Road', phone: null });
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe('Profile Renamed');
    await refused(400, /Enter the laboratory/, user, 'PATCH', '/api/lab/profile', { name: '  ' });
  });

  test('a staff account that is not linked to a laboratory is refused with a clear message', async () => {
    const u = await db.user.create({ data: { name: 'Unlinked Lab', phoneNumber: await newPhone(), role: 'LAB' } });
    const who = await asStaff(u.id, 'LAB', u.phoneNumber, u.name);
    await refused(403, /not linked to a lab/, who, 'GET', '/api/lab/tests');
    await refused(403, /not linked to a lab/, who, 'GET', '/api/lab/orders');
  });

  test('patients and reception cannot use the laboratory’s own pages', async () => {
    const [p, r] = [await patient(), await reception()];
    for (const who of [p, r]) {
      await refused(403, /does not have access/, who, 'GET', '/api/lab/tests');
      await refused(403, /does not have access/, who, 'GET', '/api/lab/orders');
      await refused(403, /does not have access/, who, 'GET', '/api/lab/profile');
    }
  });
});

/* Reception sends each test to a lab */

test.describe('reception sends tests to laboratories', () => {
  test('reception sees each test with the labs that do it, and their prices and hours', async () => {
    const t = await testName();
    const cheap = await makeLab([t]);
    const dear = await makeLab([t]);
    // The first lab sets its price and hours; the second lab keeps none and is still listed.
    const cheapRow = await db.labTest.findFirstOrThrow({ where: { testName: t, labId: cheap.lab.id } });
    await ok(cheap.user, 'PATCH', `/api/lab/tests/${cheapRow.id}`, { price: '100', turnaroundHours: 6 });
    const { rxId } = await issued(t);
    const r = await ok(await reception(), 'GET', `/api/prescriptions/${rxId}/lab-orders`);
    const row = r.tests.find((x: { testName: string }) => x.testName === t);
    expect(row.order).toBeNull();
    const ids = row.options.map((o: { id: string }) => o.id);
    expect(ids).toEqual(expect.arrayContaining([cheap.lab.id, dear.lab.id]));
    expect(row.options.find((o: { id: string }) => o.id === cheap.lab.id)).toMatchObject({ price: 10000, turnaroundHours: 6 });
  });

  test('tests cannot be sent before the doctor issues the prescription', async () => {
    const t = await testName();
    const { lab } = await makeLab([t]);
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 501 });
    const { prescription } = await ok(await doctor(), 'PUT', `/api/appointments/${v.id}/prescription`, { items: [], investigations: t, issue: false });
    await refused(400, /once the doctor has issued/, await reception(), 'GET', `/api/prescriptions/${prescription.id}/lab-orders`);
    await refused(400, /once the doctor has issued/, await reception(), 'POST', `/api/prescriptions/${prescription.id}/lab-orders`, { routes: [{ testName: t, labId: lab.id }] });
  });

  test('a test is sent with the doctor’s details and the lab’s price and promised time', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const row = await db.labTest.findFirstOrThrow({ where: { testName: t, labId: lab.id } });
    await ok(user, 'PATCH', `/api/lab/tests/${row.id}`, { price: '250', turnaroundHours: 12 });

    const { rxId } = await issued(t);
    const before = Date.now();
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);
    expect(o).toMatchObject({ labId: lab.id, status: 'SENT', price: 25000, indication: 'Fever', doctorPhone: '080 4000 0000' });
    // The promised time is the lab's hours from the moment of sending.
    expect(o.dueAt!.getTime()).toBeGreaterThanOrEqual(before + 12 * 3_600_000 - 5_000);
    expect(o.dueAt!.getTime()).toBeLessThanOrEqual(Date.now() + 12 * 3_600_000 + 5_000);
  });

  test('a test cannot go to a lab that does not do it, or that is not on the prescription', async () => {
    const t = await testName();
    const { lab } = await makeLab([await testName('Other')]);
    const { rxId } = await issued(t);
    await refused(400, /does not do/, await reception(), 'POST', `/api/prescriptions/${rxId}/lab-orders`, { routes: [{ testName: t, labId: lab.id }] });
    await refused(400, /not on this prescription/, await reception(), 'POST', `/api/prescriptions/${rxId}/lab-orders`, { routes: [{ testName: 'Not Ordered', labId: lab.id }] });
    await refused(400, /Choose a laboratory/, await reception(), 'POST', `/api/prescriptions/${rxId}/lab-orders`, { routes: [] });
    expect(await db.labOrder.count({ where: { prescriptionId: rxId } })).toBe(0);
  });

  test('sending a test again to another lab moves it, and its stage starts over', async () => {
    const t = await testName();
    const first = await makeLab([t]);
    const second = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: first.lab.id }]);
    const order = await orderOf(rxId, t);
    await ok(first.user, 'PATCH', `/api/lab/orders/${order.id}`, { to: 'COLLECTED' });
    await sendTo(rxId, [{ testName: t, labId: second.lab.id }]);
    const moved = await orderOf(rxId, t);
    expect(moved).toMatchObject({ labId: second.lab.id, status: 'SENT', sampleCollectedAt: null });
  });

  test('a later price change does not change a test that was already sent', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const row = await db.labTest.findFirstOrThrow({ where: { testName: t, labId: lab.id } });
    await ok(user, 'PATCH', `/api/lab/tests/${row.id}`, { price: '300' });
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    await ok(user, 'PATCH', `/api/lab/tests/${row.id}`, { price: '900' });
    expect((await orderOf(rxId, t)).price).toBe(30000);
  });

  test('a test that has been reported cannot be sent again', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const order = await orderOf(rxId, t);
    await ok(user, 'POST', `/api/lab/orders/${order.id}/report`, file(PDF_BYTES));
    await refused(400, /already been reported/, await reception(), 'POST', `/api/prescriptions/${rxId}/lab-orders`, { routes: [{ testName: t, labId: lab.id }] });
    expect(await stageOf(order.id)).toBe('REPORTED');
  });

  test('reception sees the lab options only, and laboratories cannot read reception’s list', async () => {
    const t = await testName();
    const { rxId } = await issued(t);
    const { user } = await makeLab([t]);
    await refused(403, /does not have access/, user, 'GET', `/api/prescriptions/${rxId}/lab-orders`);
    await refused(403, /does not have access/, await patient(), 'GET', `/api/prescriptions/${rxId}/lab-orders`);
  });
});

/* A laboratory works its tests */

test.describe('a laboratory works its tests', () => {
  test('a lab sees only its own tests, with the patient but without phone numbers', async () => {
    const t = await testName();
    const mine = await makeLab([t]);
    const theirs = await makeLab([t]);
    const p = await patient('Visible Patient QQ');
    const { rxId } = await issued(t, p);
    await sendTo(rxId, [{ testName: t, labId: mine.lab.id }]);
    const list = await ok(mine.user, 'GET', '/api/lab/orders');
    expect(list.lab).toBe(mine.lab.name);
    expect(list.orders).toHaveLength(1);
    expect(list.orders[0]).toMatchObject({ testName: t, status: 'SENT', indication: 'Fever', doctorPhone: '080 4000 0000' });
    expect(list.orders[0].prescription.patient.name).toBe(p.name);
    expect(JSON.stringify(list)).not.toContain(p.phoneNumber);
    expect((await ok(theirs.user, 'GET', '/api/lab/orders')).orders).toEqual([]);
  });

  test('a test moves to sample taken and then in the lab, in order, and cannot skip a stage', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);

    await refused(400, /cannot move to that stage/, user, 'PATCH', `/api/lab/orders/${o.id}`, { to: 'PROCESSING' });
    await refused(400, /cannot move to that stage/, user, 'PATCH', `/api/lab/orders/${o.id}`, { to: 'REPORTED' });

    await ok(user, 'PATCH', `/api/lab/orders/${o.id}`, { to: 'COLLECTED' });
    expect(await orderOf(rxId, t)).toMatchObject({ status: 'COLLECTED' });
    expect((await orderOf(rxId, t)).sampleCollectedAt).toBeTruthy();

    await ok(user, 'PATCH', `/api/lab/orders/${o.id}`, { to: 'PROCESSING' });
    expect((await orderOf(rxId, t)).processingAt).toBeTruthy();
    await refused(400, /cannot move to that stage/, user, 'PATCH', `/api/lab/orders/${o.id}`, { to: 'COLLECTED' });
  });

  test('a lab note is trimmed and saved, and another lab cannot change it', async () => {
    const t = await testName();
    const mine = await makeLab([t]);
    const theirs = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: mine.lab.id }]);
    const o = await orderOf(rxId, t);
    await ok(mine.user, 'PATCH', `/api/lab/orders/${o.id}`, { labNote: '  Haemolysed sample  ' });
    expect((await orderOf(rxId, t)).labNote).toBe('Haemolysed sample');
    await ok(mine.user, 'PATCH', `/api/lab/orders/${o.id}`, { labNote: '   ' });
    expect((await orderOf(rxId, t)).labNote).toBeNull();
    await refused(404, /not found/, theirs.user, 'PATCH', `/api/lab/orders/${o.id}`, { labNote: 'hijack' });
    await refused(400, /Nothing to save/, mine.user, 'PATCH', `/api/lab/orders/${o.id}`, {});
  });

  test('the list filters by stage and by patient or test name, and rejects bad input', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const p = await patient('Filterable Person QF');
    const { rxId } = await issued(t, p);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);

    const sent = await ok(user, 'GET', '/api/lab/orders?status=SENT&q=Filterable');
    expect(sent.orders.map((x: { id: string }) => x.id)).toEqual([o.id]);
    expect((await ok(user, 'GET', '/api/lab/orders?status=COLLECTED')).orders).toEqual([]);
    expect((await ok(user, 'GET', `/api/lab/orders?q=${encodeURIComponent(t)}`)).orders.map((x: { id: string }) => x.id)).toEqual([o.id]);
    expect((await ok(user, 'GET', '/api/lab/orders?q=no-such-thing-zz')).orders).toEqual([]);

    await refused(400, /valid stage/, user, 'GET', '/api/lab/orders?status=NOPE');
    await refused(400, /valid date range/, user, 'GET', '/api/lab/orders?from=2026-02-10&to=2026-02-01');
    await refused(400, /valid date range/, user, 'GET', '/api/lab/orders?from=not-a-date&to=2026-02-01');
  });

  test('the billing range finds tests sent in it, and the default list hides reports older than two weeks', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);
    await ok(user, 'POST', `/api/lab/orders/${o.id}/report`, file(PDF_BYTES));
    await db.labOrder.update({ where: { id: o.id }, data: { reportedAt: new Date(Date.now() - 30 * 86_400_000) } });

    expect((await ok(user, 'GET', '/api/lab/orders')).orders.map((x: { id: string }) => x.id)).not.toContain(o.id);
    const today = clinicDate();
    const inRange = await ok(user, 'GET', `/api/lab/orders?from=2000-01-01&to=${today}`);
    expect(inRange.orders.map((x: { id: string }) => x.id)).toContain(o.id);
    const outside = await ok(user, 'GET', '/api/lab/orders?from=2000-01-01&to=2000-01-02');
    expect(outside.orders).toEqual([]);
  });
});

/* Reports */

test.describe('lab reports', () => {
  test('a PDF report uploads, and the lab gets back the same file', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);
    await ok(user, 'POST', `/api/lab/orders/${o.id}/report`, file(PDF_BYTES, 'Blood Report 1.pdf'));
    const saved = await orderOf(rxId, t);
    expect(saved).toMatchObject({ status: 'REPORTED', reportType: 'application/pdf', reportName: 'Blood-Report-1.pdf' });
    expect(saved.reportedAt).toBeTruthy();

    const dl = await call(user, 'GET', `/api/lab/orders/${o.id}/report`);
    expect(dl.status).toBe(200);
    expect(dl.headers.get('content-type')).toBe('application/pdf');
    expect(dl.headers.get('content-disposition')).toContain('attachment');
    expect(dl.headers.get('content-disposition')).toContain('Blood-Report-1.pdf');
    expect(dl.headers.get('cache-control')).toContain('no-store');
    expect(dl.text.startsWith('%PDF-1.4')).toBe(true);
  });

  test('a PNG report is accepted, and the file type comes from its contents, not its name', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);
    await ok(user, 'POST', `/api/lab/orders/${o.id}/report`, file(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), 'scan.png', 'image/png'));
    expect((await orderOf(rxId, t)).reportType).toBe('image/png');
    expect((await call(user, 'GET', `/api/lab/orders/${o.id}/report`)).headers.get('content-type')).toBe('image/png');

    // A text file renamed to .pdf is not a report.
    const t2 = await testName();
    const other = await makeLab([t2]);
    const { rxId: rx2 } = await issued(t2);
    await sendTo(rx2, [{ testName: t2, labId: other.lab.id }]);
    const o2 = await orderOf(rx2, t2);
    await refused(400, /PDF, JPG or PNG/, other.user, 'POST', `/api/lab/orders/${o2.id}/report`, file(Buffer.from('hello, not a pdf'), 'fake.pdf'));
    expect(await stageOf(o2.id)).toBe('SENT');
  });

  test('reports that are too large, missing, or sent to another lab’s test are refused', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);
    const big = Buffer.alloc(8_000_001);
    PDF_BYTES.copy(big);
    await refused(413, /too large/, user, 'POST', `/api/lab/orders/${o.id}/report`, file(big));
    await refused(400, /Choose the report file/, user, 'POST', `/api/lab/orders/${o.id}/report`, new FormData());
    const intruder = await makeLab([await testName()]);
    await refused(404, /not found/, intruder.user, 'POST', `/api/lab/orders/${o.id}/report`, file(PDF_BYTES));
    expect(await stageOf(o.id)).toBe('SENT');
  });

  test('uploading again replaces the earlier report', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);
    await ok(user, 'POST', `/api/lab/orders/${o.id}/report`, file(PDF_BYTES, 'first.pdf'));
    await ok(user, 'POST', `/api/lab/orders/${o.id}/report`, file(Buffer.from('%PDF-1.7\n% corrected\n'), 'second.pdf'));
    const saved = await orderOf(rxId, t);
    expect(saved.reportName).toBe('second.pdf');
    const dl = await call(user, 'GET', `/api/lab/orders/${o.id}/report`);
    expect(dl.text).toContain('corrected');
  });

  test('the report goes to reception and the patient’s own website; nobody else can read it', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const owner = await patient();
    const stranger = await patient();
    const { rxId } = await issued(t, owner);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);

    // Before upload: nothing to download yet.
    await refused(404, /not been uploaded yet/, await reception(), 'GET', `/api/lab/orders/${o.id}/report`);
    await refused(404, /not been uploaded yet/, owner, 'GET', `/api/lab/orders/${o.id}/report`);

    await ok(user, 'POST', `/api/lab/orders/${o.id}/report`, file(PDF_BYTES));
    expect((await call(user, 'GET', `/api/lab/orders/${o.id}/report`)).status).toBe(200);
    expect((await call(await reception(), 'GET', `/api/lab/orders/${o.id}/report`)).status).toBe(200);
    expect((await call(owner, 'GET', `/api/lab/orders/${o.id}/report`)).status).toBe(200);
    await refused(404, /not found/, stranger, 'GET', `/api/lab/orders/${o.id}/report`);
    const other = await makeLab([await testName()]);
    await refused(404, /not found/, other.user, 'GET', `/api/lab/orders/${o.id}/report`);
    await refused(403, /does not have access/, await doctor(), 'GET', `/api/lab/orders/${o.id}/report`);
  });

  test('a patient sees their own reports on the bookings page and no one else’s', async () => {
    const t = await testName();
    const { user, lab } = await makeLab([t]);
    const owner = await patient();
    const { rxId } = await issued(t, owner);
    await sendTo(rxId, [{ testName: t, labId: lab.id }]);
    const o = await orderOf(rxId, t);

    // Sent but not yet reported: not listed.
    expect((await ok(owner, 'GET', '/api/patient/lab-reports')).reports).toEqual([]);

    await ok(user, 'POST', `/api/lab/orders/${o.id}/report`, file(PDF_BYTES, 'mine.pdf'));
    const { reports } = await ok(owner, 'GET', '/api/patient/lab-reports');
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ id: o.id, testName: t, labName: lab.name, doctorName: 'Dr Meera Iyer', reportName: 'mine.pdf' });
    expect(typeof reports[0].prescriptionNo).toBe('string');

    expect((await ok(await patient(), 'GET', '/api/patient/lab-reports')).reports).toEqual([]);
    await refused(403, /does not have access/, user, 'GET', '/api/patient/lab-reports');
  });
});

/* Medical certificates */

test.describe('medical certificates', () => {
  test('reception makes a certificate for a visit the patient attended, and it is numbered and downloadable', async () => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 502 });
    const made = await ok(await reception(), 'POST', `/api/appointments/${v.id}/certificate`, { restFrom: clinicDate(), restDays: 3, reason: 'Viral fever' });
    expect(made.certificate.number).toEqual(expect.any(Number));
    const pdf = await call(await reception(), 'GET', `/api/certificates/${made.certificate.id}/pdf`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(pdf.headers.get('content-disposition')).toContain(`Medical-certificate-${made.certificate.number}.pdf`);
    expect(pdf.text.startsWith('%PDF-')).toBe(true);
  });

  test('a certificate is refused for a visit that has not been attended, and for bad input', async () => {
    const p = await patient();
    const scheduled = await visit(p, { status: 'SCHEDULED' });
    const r = await reception();
    await refused(400, /attended/, r, 'POST', `/api/appointments/${scheduled.id}/certificate`, { restFrom: clinicDate(), restDays: 2 });
    const attended = await visit(p, { status: 'CHECKED_IN', tokenNumber: 503 });
    await refused(400, /first day of rest/, r, 'POST', `/api/appointments/${attended.id}/certificate`, { restFrom: 'soon', restDays: 2 });
    await refused(400, /rest days/, r, 'POST', `/api/appointments/${attended.id}/certificate`, { restFrom: clinicDate(), restDays: 0 });
    await refused(400, /rest days/, r, 'POST', `/api/appointments/${attended.id}/certificate`, { restFrom: clinicDate(), restDays: 400 });
    await refused(404, /not found/, r, 'POST', '/api/appointments/no-such-visit/certificate', { restFrom: clinicDate(), restDays: 1 });
  });

  test('the visit’s doctor can download the certificate; another doctor and the patient cannot', async () => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 504 });
    const { certificate } = await ok(await reception(), 'POST', `/api/appointments/${v.id}/certificate`, { restFrom: clinicDate(), restDays: 1 });
    expect((await call(await doctor(), 'GET', `/api/certificates/${certificate.id}/pdf`)).status).toBe(200);
    await refused(404, /not found/, await otherDoctor(), 'GET', `/api/certificates/${certificate.id}/pdf`);
    await refused(403, /does not have access/, p, 'GET', `/api/certificates/${certificate.id}/pdf`);
    await refused(404, /not found/, await reception(), 'GET', '/api/certificates/no-such-certificate/pdf');
  });

  test('certificates get a new number each time', async () => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 505 });
    const r = await reception();
    const a = await ok(r, 'POST', `/api/appointments/${v.id}/certificate`, { restFrom: clinicDate(), restDays: 1 });
    const b = await ok(r, 'POST', `/api/appointments/${v.id}/certificate`, { restFrom: clinicDate(), restDays: 2 });
    expect(b.certificate.number).toBeGreaterThan(a.certificate.number);
  });
});
