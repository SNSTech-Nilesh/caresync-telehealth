import { expect, test, signIn, rowAction, db, doctor, newName, newPhone, ok, patient, reception, session, visit, type Person } from './lib';

/* Browser checks for the laboratory portal and the three places that meet it: reception, the patient's bookings and the doctor's prescription. */

const PDF = Buffer.from('%PDF-1.4\n% screen report\n');
const reportForm = (data: Buffer, name = 'report.pdf', type = 'application/pdf') => {
  const f = new FormData();
  f.set('file', new File([new Uint8Array(data)], name, { type }));
  return f;
};
const testName = async (label = 'Panel') => `${label} ${(await newName()).split(' ')[1]}`;
const rowOf = (page: import('@playwright/test').Page, text: string) => page.locator('tbody tr').filter({ hasText: text });

async function makeLab(tests: string[]) {
  const phoneNumber = await newPhone();
  const name = `Lab ${await newName()}`;
  const r = await ok(await doctor(), 'POST', '/api/labs', { name, address: '7 Bench Street', phone: '080 5555 5555', mobile: phoneNumber, tests });
  const u = await db.user.findUniqueOrThrow({ where: { phoneNumber } });
  const user: Person = { id: u.id, name: u.name, phoneNumber, role: 'LAB', cookie: await session(u.id) };
  return { lab: r.lab as { id: string; name: string }, user };
}

/** A patient who attended today, with the doctor's prescription for these tests. */
async function issued(investigations: string, p?: Person) {
  const pat = p ?? (await patient());
  const v = await visit(pat, { status: 'CHECKED_IN', tokenNumber: 600 });
  const { prescription } = await ok(await doctor(), 'PUT', `/api/appointments/${v.id}/prescription`, {
    items: [{ name: 'Tab. Paracetamol 500 mg', frequency: '1-0-1', timing: 'After food', duration: '5 days' }],
    investigations,
    complaints: 'Cough',
    diagnosis: 'Fever',
    issue: true,
  });
  return { patient: pat, visit: v, rxId: prescription.id as string };
}

const sendTo = async (rxId: string, testName: string, labId: string) =>
  ok(await reception(), 'POST', `/api/prescriptions/${rxId}/lab-orders`, { routes: [{ testName, labId }] });

/* The laboratory portal */

test.describe('laboratory portal', () => {
  test('a laboratory signs in with its mobile code and lands on its work board', async ({ open }) => {
    const { lab, user } = await makeLab([await testName()]);
    const page = await open(null, '/lab');
    await signIn(page, user.phoneNumber);
    await expect(page.getByRole('heading', { name: lab.name })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'All' })).toBeVisible();
  });

  test('a test walks through sample taken, in the lab and reported, with a note, and the report downloads', async ({ open }) => {
    const t = await testName('Walk');
    const { lab, user } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, t, lab.id);

    const page = await open(user, '/lab');
    const row = page.locator('li').filter({ hasText: t });
    await expect(row.getByText('To collect', { exact: true })).toBeVisible();

    await row.getByRole('button', { name: 'Sample taken', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${t}: sample taken` })).toBeVisible();
    await expect(row.getByText('Sample taken', { exact: true })).toBeVisible();

    await row.getByRole('button', { name: 'Start in the lab', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${t}: in the lab` })).toBeVisible();

    await row.getByPlaceholder('Note for this test').fill('Sample slightly haemolysed');
    await row.getByPlaceholder('Note for this test').blur();
    await expect(page.getByRole('status').filter({ hasText: 'Note saved' })).toBeVisible();

    await row.locator('input[type="file"]').setInputFiles({ name: 'walk-report.pdf', mimeType: 'application/pdf', buffer: PDF });
    await expect(page.getByRole('status').filter({ hasText: `Report for ${t} sent to reception.` })).toBeVisible();
    await expect(row.getByText('Reported', { exact: true })).toBeVisible();

    const [download] = await Promise.all([page.waitForEvent('download'), row.getByRole('button', { name: 'Download report', exact: true }).click()]);
    expect(download.suggestedFilename()).toBe('walk-report.pdf');
  });

  test('the tabs and the search narrow the work board', async ({ open }) => {
    const t = await testName('Filter');
    const { lab, user } = await makeLab([t]);
    const p = await patient('Searchable Person QS');
    const { rxId } = await issued(t, p);
    await sendTo(rxId, t, lab.id);

    const page = await open(user, '/lab');
    await expect(page.locator('li').filter({ hasText: t })).toBeVisible();

    await page.getByRole('tab', { name: 'Reports ready' }).click();
    await expect(page.getByText('Nothing here.')).toBeVisible();
    await page.getByRole('tab', { name: 'To collect' }).click();
    await expect(page.locator('li').filter({ hasText: t })).toBeVisible();

    await page.getByRole('tab', { name: 'All' }).click();
    await page.getByLabel('Search by patient or test').fill('Searchable Person');
    await expect(page.locator('li').filter({ hasText: t })).toBeVisible();
    await page.getByLabel('Search by patient or test').fill('no-such-thing-zz');
    await expect(page.getByText('Nothing here.')).toBeVisible();
  });

  test('a test past its promised time is marked overdue', async ({ open }) => {
    const t = await testName('Late');
    const { lab, user } = await makeLab([t]);
    const { rxId } = await issued(t);
    await sendTo(rxId, t, lab.id);
    await db.labOrder.updateMany({ where: { prescription: { id: rxId }, testName: t }, data: { dueAt: new Date(Date.now() - 3_600_000) } });

    const page = await open(user, '/lab');
    const row = page.locator('li').filter({ hasText: t });
    await expect(row.getByText('Overdue', { exact: true })).toBeVisible();
  });

  test('the price list adds a test with its price and hours, and a price can be changed on the row', async ({ open }) => {
    const { user } = await makeLab([await testName()]);
    const name = await testName('Priced');
    const page = await open(user, '/lab/prices');
    await page.getByLabel('Test', { exact: true }).fill(name);
    await page.getByLabel('Price, ₹', { exact: true }).fill('450');
    await page.getByLabel('Hours to report', { exact: true }).fill('24');
    await page.getByRole('button', { name: 'Add test', exact: true }).click();

    const row = page.locator('li').filter({ hasText: name });
    await expect(row).toBeVisible();
    await expect(row.getByText('₹450', { exact: true })).toBeVisible();
    await row.getByLabel(`Price of ${name}, rupees`).fill('500');
    await row.getByLabel(`Price of ${name}, rupees`).blur();
    await expect.poll(async () => (await db.labTest.findFirstOrThrow({ where: { testName: name } })).price).toBe(50000);
  });

  test('the patients page lists the patient with the tests done for them', async ({ open }) => {
    const t = await testName('History');
    const { lab, user } = await makeLab([t]);
    const p = await patient('History Person QH');
    const { rxId } = await issued(t, p);
    await sendTo(rxId, t, lab.id);

    const page = await open(user, '/lab/patients');
    await expect(page.getByRole('button', { name: /History Person QH/ })).toBeVisible();
    await page.getByRole('button', { name: /History Person QH/ }).click();
    await expect(page.getByText(t, { exact: false })).toBeVisible();
    // Phone numbers stay off the laboratory's screens.
    await expect(page.getByText(p.phoneNumber)).toHaveCount(0);
  });

  test('billing adds up the tests sent in the range and the CSV downloads', async ({ open }) => {
    const t = await testName('Billed');
    const { user, lab } = await makeLab([t]);
    const priced = `${t} Priced`;
    await ok(user, 'POST', '/api/lab/tests', { testName: priced, price: '300' });
    const { rxId } = await issued(priced);
    await sendTo(rxId, priced, lab.id);

    const page = await open(user, '/lab/billing');
    await expect(page.getByText('Total billed')).toBeVisible();
    await expect(page.getByRole('cell', { name: priced, exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: '₹300', exact: true }).first()).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download CSV/ }).click()]);
    expect(download.suggestedFilename()).toMatch(/^lab-billing-.*\.csv$/);
  });

  test('the laboratory’s details save, and show the sign-in mobile', async ({ open }) => {
    const { user } = await makeLab([await testName()]);
    const page = await open(user, '/lab/profile');
    await page.getByLabel('Laboratory name').fill('Renamed Bench Labs');
    await page.getByLabel('Address').fill('21 New Road');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
    await expect(page.getByText('Sign-in mobile:', { exact: false })).toBeVisible();
    expect((await db.lab.findUniqueOrThrow({ where: { userId: user.id } })).name).toBe('Renamed Bench Labs');
    await page.reload();
    await expect(page.getByLabel('Laboratory name')).toHaveValue('Renamed Bench Labs');
  });
});

/* Reception, the patient and the report */

test.describe('reception and the patient with lab tests', () => {
  test('reception sends a test to a lab from the visit, and the lab shows the doctor’s details', async ({ open }) => {
    const t = await testName('Route');
    const { lab, user } = await makeLab([t]);
    const p = await patient();
    await issued(t, p);

    const page = await open(await reception(), '/reception');
    const row = rowOf(page, p.name);
    await expect(row).toBeVisible();
    await rowAction(row, 'Lab tests').then((b) => b.click());
    const dialog = page.getByRole('dialog', { name: `Lab tests for ${p.name}` });
    await expect(dialog).toBeVisible();
    const line = dialog.locator('li').filter({ hasText: t });
    await line.getByLabel(`Laboratory for ${t}`).selectOption(lab.id);
    await line.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(dialog.getByRole('status').filter({ hasText: `${t} sent to ${lab.name}.` })).toBeVisible();
    await expect(line.getByText(`Sent to ${lab.name}`)).toBeVisible();

    // The laboratory receives it with the doctor's diagnosis and phone.
    const labPage = await open(user, '/lab');
    const labRow = labPage.locator('li').filter({ hasText: t });
    await expect(labRow.getByText('Fever', { exact: false })).toBeVisible();
    await expect(labRow.getByText('080 4000 0000', { exact: false })).toBeVisible();
  });

  test('reception hands the report over from the lab dialog, once the lab has uploaded it', async ({ open }) => {
    const t = await testName('Handover');
    const { lab, user } = await makeLab([t]);
    const p = await patient();
    const { rxId } = await issued(t, p);
    await sendTo(rxId, t, lab.id);
    const o = await db.labOrder.findFirstOrThrow({ where: { prescriptionId: rxId, testName: t } });
    await ok(user, 'POST', `/api/lab/orders/${o.id}/report`, reportForm(PDF, 'handover.pdf'));

    const page = await open(await reception(), '/reception');
    await rowAction(rowOf(page, p.name), 'Lab tests').then((b) => b.click());
    const dialog = page.getByRole('dialog', { name: `Lab tests for ${p.name}` });
    const line = dialog.locator('li').filter({ hasText: t });
    await expect(line.getByText(/Report from/)).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), line.getByRole('button', { name: 'Download report', exact: true }).click()]);
    expect(download.suggestedFilename()).toBe('handover.pdf');
  });

  test('the patient downloads the report from bookings, and another patient does not see it', async ({ open }) => {
    const t = await testName('Mine');
    const { lab, user } = await makeLab([t]);
    const owner = await patient('Report Owner QO');
    const other = await patient();
    const { rxId } = await issued(t, owner);
    await sendTo(rxId, t, lab.id);
    const o = await db.labOrder.findFirstOrThrow({ where: { prescriptionId: rxId, testName: t } });
    await ok(user, 'POST', `/api/lab/orders/${o.id}/report`, reportForm(PDF, 'bookings-report.pdf'));

    const page = await open(owner, '/bookings');
    await expect(page.getByRole('heading', { name: 'Lab reports' })).toBeVisible();
    const item = page.locator('li').filter({ hasText: t });
    await expect(item).toContainText(lab.name);
    const [download] = await Promise.all([page.waitForEvent('download'), item.getByRole('button', { name: 'Download report', exact: true }).click()]);
    expect(download.suggestedFilename()).toBe('bookings-report.pdf');

    const stranger = await open(other, '/bookings');
    await expect(stranger.getByRole('heading', { name: 'Bookings' })).toBeVisible();
    await expect(stranger.getByRole('heading', { name: 'Lab reports' })).toHaveCount(0);
  });

  test('reception makes a medical certificate from the visit and it downloads', async ({ open }) => {
    const p = await patient();
    await visit(p, { status: 'CHECKED_IN', tokenNumber: 610 });
    const page = await open(await reception(), '/reception');
    const row = rowOf(page, p.name);
    await expect(row).toBeVisible();
    await rowAction(row, 'Medical certificate').then((b) => b.click());
    const dialog = page.getByRole('dialog', { name: `Medical certificate for ${p.name}` });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Number of days of rest').fill('3');
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Make and download' }).click()]);
    expect(download.suggestedFilename()).toMatch(/^Medical-certificate-\d+\.pdf$/);
    await expect(dialog.getByRole('button', { name: 'Download again' })).toBeVisible();
  });
});
