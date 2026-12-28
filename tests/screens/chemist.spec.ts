import { addDays, clinicDate, formatDate } from '@/lib/clinic-time';
import { MEDICINE, answer, button, chemist, db, dialog, doctor, expect, newMedicine, ok, patient, prescription, rxFor, stock, test } from './lib';

const counterRow = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('region', { name: 'Prescriptions' }).getByRole('button').filter({ hasText: name });

test.describe('chemist counter', () => {
  test('clicking the open prescription keeps ticks and quantities; opening another starts clean', async ({ open }) => {
    const med = await newMedicine();
    await stock(med);
    const p1 = await patient();
    const p2 = await patient();
    await prescription(p1, [{ ...MEDICINE, name: med }]);
    await prescription(p2, [{ ...MEDICINE, name: med }]);

    const page = await open(await chemist(), '/chemist');
    await counterRow(page, p1.name).click();
    const tick = page.getByLabel(`Give ${med}`);
    await tick.check();
    await page.getByLabel(`Quantity of ${med}`).fill('4');
    await counterRow(page, p1.name).click();
    await expect(tick).toBeChecked();
    await expect(page.getByLabel(`Quantity of ${med}`)).toHaveValue('4');

    await counterRow(page, p2.name).click();
    await expect(page.getByLabel(`Give ${med}`)).not.toBeChecked();
    await expect(page.getByLabel(`Quantity of ${med}`)).toHaveValue('10');
  });

  test('change day clears the search and the open prescription', async ({ open }) => {
    const med = await newMedicine();
    await stock(med);
    const p = await patient();
    await prescription(p, [{ ...MEDICINE, name: med }]);
    const page = await open(await chemist(), '/chemist');
    await counterRow(page, p.name).click();
    await expect(page.getByRole('region', { name: 'Medicines to give' })).toBeVisible();
    const search = page.getByPlaceholder('Name, mobile or RX number');
    await search.fill(p.name);
    await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible();

    await button(page, 'Previous day').click();
    await expect(search).toHaveValue('');
    await expect(page.getByText('Choose a prescription from the list to give its medicines.')).toBeVisible();
    await expect(page.getByRole('heading', { name: formatDate(addDays(clinicDate(), -1), { weekday: 'long', day: 'numeric', month: 'long' }) })).toBeVisible();
  });

  test('tick, change quantity, pay: bill made, stock reduced; closing pay window keeps ticks', async ({ open }) => {
    const med = await newMedicine();
    await stock(med, { packs: 2, unitsPerPack: 10, packPrice: 50 });
    const p = await patient();
    await prescription(p, [{ ...MEDICINE, name: med }]);
    const page = await open(await chemist(), '/chemist');
    await counterRow(page, p.name).click();
    await page.getByLabel(`Give ${med}`).check();
    await page.getByLabel(`Quantity of ${med}`).fill('5');
    await button(page, 'Give 1 medicine').click();
    await expect(dialog(page)).toBeVisible();

    // Closing pay window keeps ticks and quantity
    await dialog(page).getByRole('button', { name: 'Close' }).first().click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByLabel(`Give ${med}`)).toBeChecked();
    await expect(page.getByLabel(`Quantity of ${med}`)).toHaveValue('5');

    // Pay
    await button(page, 'Give 1 medicine').click();
    await dialog(page).getByRole('button', { name: 'UPI' }).click();
    await expect(page.getByText(/Bill \d+ is made and the stock is updated/)).toBeVisible();
    const m = await db.medicine.findFirstOrThrow({ where: { name: med }, include: { batches: true } });
    expect(m.batches[0].quantity).toBe(15);
  });

  test('too many, zero or empty quantity shows clear message and clears after correcting', async ({ open }) => {
    const med = await newMedicine();
    await stock(med, { packs: 1, unitsPerPack: 10 });
    const p = await patient();
    await prescription(p, [{ ...MEDICINE, name: med }]);
    const page = await open(await chemist(), '/chemist');
    await counterRow(page, p.name).click();
    await page.getByLabel(`Give ${med}`).check();
    const qty = page.getByLabel(`Quantity of ${med}`);

    await qty.fill('99');
    await button(page, 'Give 1 medicine').click();
    await expect(page.locator('p[role="alert"]')).toContainText('not enough');

    await qty.fill('0');
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
    await button(page, 'Give 1 medicine').click();
    await expect(page.locator('p[role="alert"]')).toContainText('Enter how many');

    await qty.fill('');
    await button(page, 'Give 1 medicine').click();
    await expect(page.locator('p[role="alert"]')).toContainText('Enter how many');

    await qty.fill('3');
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
    await button(page, 'Give 1 medicine').click();
    await expect(dialog(page)).toBeVisible();
  });

  test('adding the same extra medicine twice gives one line; removing it clears its error', async ({ open }) => {
    const base = await newMedicine();
    const extra = await newMedicine();
    await stock(base);
    await stock(extra, { packs: 1, unitsPerPack: 5 });
    const p = await patient();
    await prescription(p, [{ ...MEDICINE, name: base }]);
    const page = await open(await chemist(), '/chemist');
    await counterRow(page, p.name).click();

    for (let i = 0; i < 2; i++) {
      await button(page, 'Add a medicine not on the prescription').click();
      await dialog(page).getByLabel('Search stock').fill(extra);
      await dialog(page).getByRole('button', { name: new RegExp(extra) }).click();
    }
    await expect(page.getByLabel(`Give ${extra}`)).toHaveCount(1);
    await page.getByLabel(`Quantity of ${extra}`).fill('20');
    await button(page, 'Give 1 medicine').click();
    await expect(page.locator('p[role="alert"]')).toContainText('not enough');
    await page.locator('li').filter({ hasText: extra }).getByRole('button', { name: 'Remove' }).click();
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
  });

  test('if doctor changes prescription or stock is sold elsewhere before payment, sale is refused and fresh data shows', async ({ open }) => {
    const med = await newMedicine();
    await stock(med, { packs: 1, unitsPerPack: 10 });
    const p = await patient();
    const rx = await prescription(p, [{ ...MEDICINE, name: med }]);
    const page = await open(await chemist(), '/chemist');
    await counterRow(page, p.name).click();
    await page.getByLabel(`Give ${med}`).check();
    await page.getByLabel(`Quantity of ${med}`).fill('5');
    await button(page, 'Give 1 medicine').click();

    // Doctor changes prescription meanwhile
    await ok(await doctor(), 'PUT', `/api/appointments/${rx.visit.id}/prescription`, {
      items: [{ ...MEDICINE, name: med, duration: '7 days' }],
      issue: true,
    });
    await dialog(page).getByRole('button', { name: 'Cash' }).click();
    await expect(page.getByRole('status').filter({ hasText: /changed/i })).toBeVisible();
    await expect(page.getByText('The doctor changed this prescription. This is the latest version.')).toBeVisible();
    const m1 = await db.medicine.findFirstOrThrow({ where: { name: med }, include: { batches: true } });
    expect(m1.batches[0].quantity).toBe(10);

    // Stock sold elsewhere meanwhile (create before loading so it appears immediately without waiting for poll)
    const med2 = await newMedicine();
    const s2 = await stock(med2, { packs: 1, unitsPerPack: 5 });
    const p2 = await patient();
    await prescription(p2, [{ ...MEDICINE, name: med2 }]);
    await page.reload();
    await counterRow(page, p2.name).click();
    await page.getByLabel(`Give ${med2}`).check();
    await page.getByLabel(`Quantity of ${med2}`).fill('5');
    await button(page, 'Give 1 medicine').click();
    await ok(await chemist(), 'PATCH', `/api/chemist/stock/batches/${s2.batches[0].id}`, { quantity: '2', was: 5 });
    await dialog(page).getByRole('button', { name: 'Cash' }).click();
    await expect(page.getByRole('status').filter({ hasText: /enough|stock/i })).toBeVisible();
    expect((await db.medicine.findFirstOrThrow({ where: { name: med2 }, include: { batches: true } })).batches[0].quantity).toBe(2);
  });

  test('double click on payment makes one bill', async ({ open }) => {
    const med = await newMedicine();
    await stock(med, { packs: 2, unitsPerPack: 10 });
    const p = await patient();
    const rx = await prescription(p, [{ ...MEDICINE, name: med }]);
    const page = await open(await chemist(), '/chemist');
    await counterRow(page, p.name).click();
    await page.getByLabel(`Give ${med}`).check();
    await button(page, 'Give 1 medicine').click();
    await dialog(page).getByRole('button', { name: 'Cash' }).dblclick();
    await expect(page.getByText(/Bill \d+ is made and the stock is updated/)).toBeVisible();
    expect(await db.sale.count({ where: { prescriptionId: rx.id } })).toBe(1);
    expect((await db.medicine.findFirstOrThrow({ where: { name: med }, include: { batches: true } })).batches[0].quantity).toBe(10);
  });

  test('close without giving, then reopen', async ({ open }) => {
    const med = await newMedicine();
    await stock(med);
    const p = await patient();
    const rx = await prescription(p, [{ ...MEDICINE, name: med }]);
    const page = await open(await chemist(), '/chemist');
    await counterRow(page, p.name).click();
    answer(page, true);
    await button(page, 'Close without giving').click();
    await expect(button(page, 'Reopen')).toBeVisible();
    expect((await rxFor(rx.id)).closed).toBe(true);

    await button(page, 'Reopen').click();
    await expect(button(page, 'Close without giving')).toBeVisible();
    expect((await rxFor(rx.id)).closed).toBe(false);
  });
});

test.describe('bills, stock and shop details', () => {
  test('bills: cancel puts stock back, and changing day during a slow cancel shows the new day’s bills', async ({ open }) => {
    const med = await newMedicine();
    const s = await stock(med, { packs: 2, unitsPerPack: 10 });
    const p = await patient();
    const rx = await prescription(p, [{ ...MEDICINE, name: med }]);
    const detail = await rxFor(rx.id);
    await ok(await chemist(), 'POST', '/api/chemist/sales', {
      prescriptionId: rx.id,
      revision: detail.revision,
      seen: detail.seen,
      paymentMethod: 'CASH',
      lines: [{ itemId: detail.items[0].id, medicineId: s.id, quantity: 4 }],
    });

    const page = await open(await chemist(), '/chemist/sales');
    const row = page.locator('tbody tr').filter({ hasText: p.name });
    await expect(row).toBeVisible();
    await page.route('**/api/chemist/sales/*', async (r) => {
      if (r.request().method() === 'DELETE') await new Promise((f) => setTimeout(f, 800));
      return r.continue().catch(() => { });
    });
    answer(page, true);
    await row.getByRole('button', { name: 'Cancel' }).click();
    await button(page, 'Previous day').click();
    await expect(page.getByRole('heading', { name: formatDate(addDays(clinicDate(), -1), { weekday: 'long', day: 'numeric', month: 'long' }) })).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page.getByText('Getting bills ready…')).toHaveCount(0);
    await expect(page.locator('tbody tr').filter({ hasText: p.name })).toHaveCount(0);
    expect((await db.medicine.findFirstOrThrow({ where: { name: med }, include: { batches: true } })).batches[0].quantity).toBe(20);
  });

  test('stock batches: saving one keeps what was typed in another, conflict shows error, and unsaved count asks before close', async ({ open }) => {
    const med = await newMedicine();
    const c = await chemist();
    const year = new Date().getFullYear() + 2;
    await ok(c, 'POST', '/api/chemist/stock', { name: med, form: 'TABLET', batchNo: 'A1', expiry: `${year}-05`, packs: 2, unitsPerPack: 10, packPrice: 50, lowAt: 5 });
    await ok(c, 'POST', '/api/chemist/stock', { name: med, form: 'TABLET', batchNo: 'B2', expiry: `${year}-08`, packs: 3, unitsPerPack: 10, packPrice: 50, lowAt: 5 });
    const m = await db.medicine.findFirstOrThrow({ where: { name: med }, include: { batches: true } });
    const b2 = m.batches.find((b) => b.batchNo === 'B2')!;

    const page = await open(c, '/chemist/stock');
    await page.locator('tbody tr').filter({ hasText: med }).getByRole('button', { name: 'Batches' }).click();
    const d = dialog(page);
    await d.getByLabel('Quantity in batch A1').fill('18');
    await d.getByLabel('Quantity in batch B2').fill('25');

    // Closing with unsaved counts asks first
    const askNo = answer(page, false);
    await d.getByRole('button', { name: 'Close' }).first().click();
    await expect.poll(() => askNo.length).toBe(1);

    // Saving A1 keeps B2's typed value (wait for both the PATCH and the stock reload before mutating B2)
    const a1Save = d.locator('li').filter({ hasText: 'A1' }).getByRole('button', { name: 'Save' });
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/chemist/stock') && res.request().method() === 'GET' && res.status() === 200),
      a1Save.click(),
    ]);
    await expect.poll(async () => (await db.medicine.findFirstOrThrow({ where: { name: med }, include: { batches: true } })).batches.find((b) => b.batchNo === 'A1')!.quantity).toBe(18);
    await expect(a1Save).toBeDisabled();
    await expect(d.getByLabel('Quantity in batch B2')).toHaveValue('25');

    // Conflict on B2 shows error
    await ok(c, 'PATCH', `/api/chemist/stock/batches/${b2.id}`, { quantity: '22', was: 30 });
    await d.locator('li').filter({ hasText: 'B2' }).getByRole('button', { name: 'Save' }).click();
    await expect(d.getByText(/changed/i)).toBeVisible();

    // Once saved with current value, closing does not ask
    const askAfter = answer(page, false);
    await d.getByLabel('Quantity in batch B2').fill('22');
    await d.getByRole('button', { name: 'Close' }).first().click();
    await expect(dialog(page)).toHaveCount(0);
    expect(askAfter).toHaveLength(0);
  });

  test('add stock: switching medicine updates pack fields, Not in the list resets them, batch/expiry stay, and message uses right unit', async ({ open }) => {
    const tab = await newMedicine();
    const bot = `Syr. TestBot ${Date.now()}`;
    const c = await chemist();
    const year = String(new Date().getFullYear() + 2);
    await ok(c, 'POST', '/api/chemist/stock', { name: tab, form: 'TABLET', batchNo: 'T1', expiry: `${year}-05`, packs: 1, unitsPerPack: 15, packPrice: 75, lowAt: 30 });
    await ok(c, 'POST', '/api/chemist/stock', { name: bot, form: 'BOTTLE', batchNo: 'S1', expiry: `${year}-06`, packs: 1, unitsPerPack: 1, packPrice: 120, lowAt: 4 });

    const page = await open(c, '/chemist/stock');
    await button(page, 'Add stock').click();
    const d = dialog(page);
    await d.getByLabel('Batch no.').fill('NEW9');
    await d.getByLabel('Expiry month').selectOption('07');
    await d.getByLabel('Expiry year').selectOption(year);

    const picker = d.locator('label:has(span:text-is("Medicine, with strength")) select');
    await picker.selectOption(tab);
    await expect(d.getByLabel('In each strip')).toHaveValue('15');
    await expect(d.getByLabel('MRP of one strip, ₹')).toHaveValue('75');
    await expect(d.getByLabel('Warn me when only this many are left')).toHaveValue('30');
    await expect(d.getByLabel('Batch no.')).toHaveValue('NEW9');

    await picker.selectOption(bot);
    await expect(d.getByLabel('In each pack')).toHaveValue('1');
    await expect(d.getByLabel('MRP of one pack, ₹')).toHaveValue('120');
    await expect(d.getByLabel('Warn me when only this many are left')).toHaveValue('4');
    await expect(d.getByLabel('Batch no.')).toHaveValue('NEW9');

    await picker.selectOption('__new');
    await expect(d.locator('label:has(span:text-is("Type")) select')).toHaveValue('TABLET');
    await expect(d.getByLabel('In each strip')).toHaveValue('10');
    await expect(d.getByLabel('MRP of one strip, ₹')).toHaveValue('');
    await expect(d.getByLabel('Warn me when only this many are left')).toHaveValue('20');
    await expect(d.getByLabel('Batch no.')).toHaveValue('NEW9');

    await picker.selectOption(bot);
    await d.getByLabel('Packs received').fill('2');
    await d.getByRole('button', { name: 'Add 2 bottles' }).click();
    await expect(page.getByText(`Added 2 bottles of ${bot}`)).toBeVisible();
  });

  test('shop details: Saved disappears on the next edit', async ({ open }) => {
    const page = await open(await chemist(), '/chemist/shop');
    const name = page.getByLabel('Shop name');
    await name.fill('CareSync Pharmacy Test');
    await button(page, 'Save').click();
    await expect(page.getByText('Saved')).toBeVisible();
    await name.fill('CareSync Pharmacy Test 2');
    await expect(page.getByText('Saved')).toHaveCount(0);
  });
});
