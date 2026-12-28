import { MEDICINE, button, chemist, db, dialog, doctor, expect, hold, newMedicine, patient, pick, prescription, reception, slot, stock, test, visit } from './lib';

test.use({ viewport: { width: 375, height: 812 } });

const noSidewaysScroll = async (page: import('@playwright/test').Page, label: string) => {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `${label} overflows horizontally (${scrollWidth} > ${clientWidth})`).toBeLessThanOrEqual(clientWidth);
};

const noDialogOverflow = async (page: import('@playwright/test').Page, label: string) => {
  const d = dialog(page);
  await expect(d).toBeVisible();
  const { scrollWidth, clientWidth } = await d.evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
  expect(scrollWidth, `${label} dialog overflows horizontally (${scrollWidth} > ${clientWidth})`).toBeLessThanOrEqual(clientWidth);
};

test.describe('phone layout and main flows (375×812)', () => {
  test('public pages: /about, /login, /signup fit at 375×812', async ({ open }) => {
    for (const path of ['/about', '/login', '/signup']) {
      const page = await open(null, path);
      await noSidewaysScroll(page, path);
    }
  });

  test('patient books a visit on phone', async ({ open }) => {
    const p = await patient();
    const page = await open(p, '/');
    await noSidewaysScroll(page, '/');
    await pick(page, await slot());
    await button(page, 'Pay at clinic').click();
    await expect(page.getByRole('heading', { name: 'Your visit is booked' })).toBeVisible();
    await noSidewaysScroll(page, '/ confirmed');
  });

  test('reception checks in, adds a walk-in, and books a lead on phone', async ({ open }) => {
    const p = await patient();
    await visit(p, { scheduledAt: new Date(Math.floor(Date.now() / 300_000) * 300_000) });
    const leadP = await patient();
    const h = await hold(leadP);
    await db.bookingRequest.update({ where: { id: h.id }, data: { heldUntil: new Date(Date.now() - 60_000) } });

    const page = await open(await reception(), '/reception');
    await noSidewaysScroll(page, '/reception');
    await page.locator('tbody tr').filter({ hasText: p.name }).getByRole('button', { name: 'Check in' }).click();
    await expect(page.getByRole('status').filter({ hasText: `${p.name} has token` })).toBeVisible();

    await button(page, 'Add a patient').click();
    await noDialogOverflow(page, 'Add a patient');
    await dialog(page).getByLabel('Mobile number').fill((await patient()).phoneNumber);
    await dialog(page).getByLabel('Patient’s name').fill('Phone Walkin');
    await dialog(page).getByRole('button', { name: 'Give token' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Phone Walkin has token' })).toBeVisible();

    await page.getByRole('link', { name: /^Leads/ }).click();
    await expect(page.getByRole('heading', { name: 'Leads' })).toBeVisible();
    await noSidewaysScroll(page, '/reception/leads');
    await page.locator('tbody tr').filter({ hasText: leadP.name }).getByRole('button', { name: 'Book' }).click();
    await noDialogOverflow(page, 'Book lead');
    await dialog(page).getByRole('button', { name: 'Book, pay at the desk' }).click();
    await expect(page.getByRole('status').filter({ hasText: `${leadP.name} is booked` })).toBeVisible();
  });

  test('doctor screens and writing/sending a prescription on phone', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 720 });
    const d = await doctor();
    for (const path of ['/doctor/dashboard', `/doctor/patients/${p.id}`, '/doctor/earnings', '/doctor/staff', '/doctor/profile']) {
      const page = await open(d, path);
      await noSidewaysScroll(page, path);
    }

    const vPage = await open(d, `/doctor/visits/${v.id}`);
    await expect(vPage.getByRole('textbox', { name: 'Diagnosis' })).toBeVisible();
    await noSidewaysScroll(vPage, '/doctor/visits/[id]');
    await vPage.getByRole('combobox', { name: 'Medicine 1', exact: true }).fill('Tab. PhoneMed 500 mg');
    await button(vPage, 'Finish and send to reception').click();
    await expect(vPage.getByText('Sent to reception for printing')).toBeVisible();
  });

  test('chemist gives medicine and takes payment on phone', async ({ open }) => {
    const med = await newMedicine();
    await stock(med, { packs: 2, unitsPerPack: 10 });
    const p = await patient();
    await prescription(p, [{ ...MEDICINE, name: med }]);
    const page = await open(await chemist(), '/chemist');
    await noSidewaysScroll(page, '/chemist');
    await page.getByRole('region', { name: 'Prescriptions' }).getByRole('button').filter({ hasText: p.name }).click();
    await expect(page.getByRole('region', { name: 'Medicines to give' })).toBeVisible();
    await noSidewaysScroll(page, '/chemist open rx');
    await page.getByLabel(`Give ${med}`).check();
    await button(page, 'Give 1 medicine').click();
    await noDialogOverflow(page, 'Chemist pay');
    await dialog(page).getByRole('button', { name: 'Cash' }).click();
    await expect(page.getByText(/Bill \d+ is made and the stock is updated/)).toBeVisible();
  });
});
