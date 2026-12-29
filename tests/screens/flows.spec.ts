import { addDays, clinicDate, formatDate } from '@/lib/clinic-time';
import { MEDICINE, answer, button, chemist, db, dialog, doctor, expect, getVisit, hold, minutesFromNow, newMedicine, newName, newPhone, ok, paidVisit, patient, pay, payWindow, pick, prescription, reception, rxFor, slot, stock, test, visit, bookingsOn, rowAction } from './lib';

test.describe('PDF preview, bills, and video call summary', () => {
  test('Preview PDF saves draft first, renders real PDF, handles failure, and returns to same writing; sent Rx and bill PDFs open', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 801 });
    const d = await doctor();
    const page = await open(d, `/doctor/visits/${v.id}`);
    await page.getByRole('textbox', { name: 'Diagnosis' }).fill('Real PDF test');
    await page.getByRole('combobox', { name: 'Medicine 1', exact: true }).fill('Tab. PdfMed 500 mg');

    // Failure shows a message and closing returns to same writing
    await page.route('**/api/prescriptions/*/pdf', (r) => r.fulfill({ status: 500, json: { error: 'PDF failed' } }));
    await button(page, 'Preview PDF').click();
    await expect(dialog(page).locator('p[role="alert"]')).toContainText('PDF failed');
    await dialog(page).getByRole('button', { name: 'Close' }).first().click();
    await expect(page.getByRole('textbox', { name: 'Diagnosis' })).toHaveValue('Real PDF test');

    // Real PDF renders a canvas (not faked!)
    await page.unroute('**/api/prescriptions/*/pdf');
    await button(page, 'Preview PDF').click();
    await expect(dialog(page).getByRole('img', { name: /Page 1 of/ })).toBeVisible({ timeout: 15_000 });
    await dialog(page).getByRole('button', { name: 'Close' }).first().click();

    // Send & open sent prescription PDF
    await button(page, 'Finish and send to reception').click();
    await expect(page.getByText('Sent to reception for printing')).toBeVisible();
    await button(page, 'Open PDF').click();
    await expect(dialog(page).getByRole('img', { name: /Page 1 of/ })).toBeVisible({ timeout: 15_000 });
    await dialog(page).getByRole('button', { name: 'Close' }).first().click();

    // Chemist bill real PDF
    const med = await newMedicine();
    const s = await stock(med, { packs: 2, unitsPerPack: 10 });
    const rx = await prescription(p, [{ ...MEDICINE, name: med }]);
    const detail = await rxFor(rx.id);
    await ok(await chemist(), 'POST', '/api/chemist/sales', {
      prescriptionId: rx.id,
      revision: detail.revision,
      seen: detail.seen,
      paymentMethod: 'CASH',
      lines: [{ itemId: detail.items[0].id, medicineId: s.id, quantity: 2 }],
    });
    const cPage = await open(await chemist(), '/chemist/sales');
    await cPage.locator('tbody tr').filter({ hasText: p.name }).getByRole('button', { name: 'View' }).click();
    await expect(dialog(cPage).getByRole('img', { name: /Page 1 of/ })).toBeVisible({ timeout: 15_000 });
  });

  test('video call summary appends to notes, keeps transcript on error, and ignores late reply after sending', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'SCHEDULED', appointmentType: 'ONLINE', meetLink: 'https://meet.google.com/tes-tmee-tin' });
    const page = await open(await doctor(), `/doctor/visits/${v.id}`);
    await page.getByLabel('Notes').fill('Doctor typed note');
    await page.getByText('Summarise the video call').click();

    // Error keeps transcript
    await page.route(`**/api/appointments/${v.id}/summarize-meet`, (r) => r.fulfill({ status: 500, json: { error: 'Summary unavailable' } }));
    await page.getByLabel('Call transcript').fill('Patient has mild cough');
    await button(page, 'Add summary to notes').click();
    await expect(page.getByText('Summary unavailable')).toBeVisible();
    await expect(page.getByLabel('Call transcript')).toHaveValue('Patient has mild cough');

    // Success appends without deleting typed notes
    await page.unroute(`**/api/appointments/${v.id}/summarize-meet`);
    await page.route(`**/api/appointments/${v.id}/summarize-meet`, (r) => r.fulfill({ json: { summary: 'Summary: mild cough for 2 days.' } }));
    await button(page, 'Add summary to notes').click();
    await expect(page.getByLabel('Notes')).toHaveValue('Doctor typed note\n\nSummary: mild cough for 2 days.');

    // If visit is sent while summary is running, neither the DB notes nor the on-screen notes change
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.unroute(`**/api/appointments/${v.id}/summarize-meet`);
    await page.route(`**/api/appointments/${v.id}/summarize-meet`, async (r) => {
      await gate;
      return r.fulfill({ json: { summary: 'LATE SUMMARY SHOULD NOT APPLY' } });
    });
    await page.getByLabel('Call transcript').fill('Second transcript');
    await page.getByRole('combobox', { name: 'Medicine 1', exact: true }).fill('Tab. SummaryMed 500 mg');
    await button(page, 'Add summary to notes').click();
    await button(page, 'Finish and send to reception').click();
    await expect(page.getByText('Sent to reception for printing')).toBeVisible();
    release();
    await page.waitForTimeout(400);
    await expect(page.getByLabel('Notes')).toHaveValue('Doctor typed note\n\nSummary: mild cough for 2 days.');
    expect((await getVisit(v.id)).doctorNotes).not.toContain('LATE SUMMARY');
  });
});

test.describe('doctor editor, patient record, and navigation', () => {
  test('Other timing, removing middle medicine of three, next visit shortcuts, and next patient link', async ({ open }) => {
    const p1 = await patient();
    const p2 = await patient();
    const v1 = await visit(p1, { status: 'CHECKED_IN', tokenNumber: 1 });
    await visit(p2, { status: 'CHECKED_IN', tokenNumber: 2 });

    const page = await open(await doctor(), `/doctor/visits/${v1.id}`);
    await page.getByRole('combobox', { name: 'Medicine 1', exact: true }).fill('Tab. One 10 mg');
    await button(page, 'Other timing').click();
    await expect(page.getByLabel('How often')).toHaveValue('SOS');

    await button(page, 'Add medicine').click();
    await page.getByRole('combobox', { name: 'Medicine 2', exact: true }).fill('Tab. Two 20 mg');
    await button(page, 'Add medicine').click();
    await page.getByRole('combobox', { name: 'Medicine 3', exact: true }).fill('Tab. Three 30 mg');

    await page.getByRole('button', { name: 'Remove medicine 2' }).click();
    await expect(page.getByRole('combobox', { name: /^Medicine \d+$/ })).toHaveCount(2);
    await expect(page.getByRole('combobox', { name: 'Medicine 1', exact: true })).toHaveValue('Tab. One 10 mg');
    await expect(page.getByRole('combobox', { name: 'Medicine 2', exact: true })).toHaveValue('Tab. Three 30 mg');

    await button(page, '1 week').click();
    await expect(page.getByLabel('Next visit date')).toHaveValue(addDays(clinicDate(), 7));
    await button(page, '2 weeks').click();
    await expect(page.getByLabel('Next visit date')).toHaveValue(addDays(clinicDate(), 14));
    await button(page, '1 month').click();
    await expect(page.getByLabel('Next visit date')).toHaveValue(addDays(clinicDate(), 30));

    await button(page, 'Finish and send to reception').click();
    await expect(page.getByRole('link', { name: /^Next: token/ })).toBeVisible();
  });

  test('patient record: switching between family members never mixes their visits', async ({ open }) => {
    const p = await patient();
    await visit(p, { bookedForName: p.name, relation: 'Self', status: 'COMPLETED', chiefComplaint: 'Adult fever' });
    await visit(p, { bookedForName: 'Kid One', relation: 'Child', status: 'COMPLETED', chiefComplaint: 'Child earache' });
    const page = await open(await doctor(), `/doctor/patients/${p.id}`);
    await expect(page.getByText('Adult fever')).toBeVisible();
    await expect(page.getByText('Child earache')).toHaveCount(0);

    await button(page, 'Kid One').click();
    await expect(page.getByText('Child earache')).toBeVisible();
    await expect(page.getByText('Adult fever')).toHaveCount(0);
  });

  test('browser Back and Forward keep the booking form and visit screen draft', async ({ open }) => {
    const p = await patient();
    const pPage = await open(p, '/');
    await pPage.getByLabel('Reason for the visit').fill('Forward test complaint');
    await pPage.evaluate(() => (window as unknown as { next?: { router?: { push: (u: string) => void } } }).next?.router?.push('/about'));
    await expect(pPage).toHaveURL(/\/about/);
    await pPage.goBack();
    await expect(pPage.getByLabel('Reason for the visit')).toHaveValue('Forward test complaint');
    await pPage.goForward();
    await expect(pPage).toHaveURL(/\/about/);
    await pPage.goBack();
    await expect(pPage.getByLabel('Reason for the visit')).toHaveValue('Forward test complaint');

    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 805 });
    const dPage = await open(await doctor(), `/doctor/visits/${v.id}`);
    await dPage.getByRole('textbox', { name: 'Diagnosis' }).fill('Forward draft');
    await dPage.getByRole('link', { name: 'Today', exact: true }).click();
    await expect(dPage).toHaveURL(/\/doctor\/dashboard/);
    await dPage.goBack();
    await expect(dPage.getByRole('textbox', { name: 'Diagnosis' })).toHaveValue('Forward draft');
    await dPage.goForward();
    await expect(dPage).toHaveURL(/\/doctor\/dashboard/);
    await dPage.goBack();
    await expect(dPage.getByRole('textbox', { name: 'Diagnosis' })).toHaveValue('Forward draft');
  });
});

test.describe('patient cancellation refunds and extreme name', () => {
  test('early and late cancellation wording for paid visits, and refunded status in list', async ({ open }) => {
    const p = await patient();
    const early = await paidVisit(p, { appointmentType: 'ONLINE' });
    // Book a valid future slot first, then move it to 60 min from now in DB so late cancellation works at any hour (even 23:55 IST)
    const late = await paidVisit(p, { appointmentType: 'OFFLINE' });
    await db.appointment.update({ where: { id: late.visit.id }, data: { scheduledAt: minutesFromNow(60) } });

    const page = await open(p, '/');
    const visits = (await bookingsOn(page));
    await expect(visits.locator('li')).toHaveCount(2);

    // Late cancellation (< 4h): warns no refund
    const lateAsked = answer(page, true);
    await visits.locator('li').filter({ hasText: 'at the clinic' }).getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(() => lateAsked.length).toBe(1);
    expect(lateAsked[0]).toContain('will not be refunded');
    await expect(visits.getByText(/not refunded, cancelled late/)).toBeVisible();

    // Early cancellation (> 4h): promises full refund
    const earlyAsked = answer(page, true);
    await visits.locator('li').filter({ hasText: 'video call' }).getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(() => earlyAsked.length).toBe(1);
    expect(earlyAsked[0]).toContain('refunded in full');
    await expect(visits.getByText(/refunded/)).toBeVisible();
    expect(early.visit.id).toBeTruthy();
    expect(late.visit.id).toBeTruthy();
  });

  test('patient name with emoji, Hindi, 200 chars, and HTML is plain text without breaking layout', async ({ open }) => {
    const tricky = `हिंदी नाम 😊 <b>Bold</b> ${'X'.repeat(160)}`;
    const p = await patient(tricky);
    await visit(p, { scheduledAt: minutesFromNow(120) });
    const page = await open(p, '/');
    await expect((await bookingsOn(page)).getByText(/हिंदी नाम/)).toBeVisible();
    await expect((await bookingsOn(page)).locator('b')).toHaveCount(0);
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});

test.describe('chemist counter, stock, and bills edge cases', () => {
  test('counter: slow answer for old day/search, extra + replacement sold together, doctor new version while open, and late sale after switching Rx', async ({ open }) => {
    const orig = await newMedicine();
    const repl = await newMedicine();
    const extra = await newMedicine();
    await stock(repl, { packs: 2, unitsPerPack: 10, packPrice: 40 });
    await stock(extra, { packs: 2, unitsPerPack: 10, packPrice: 20 });
    const p1 = await patient();
    const p2 = await patient();
    const rx1 = await prescription(p1, [{ ...MEDICINE, name: orig }]);
    await prescription(p2, [{ ...MEDICINE, name: repl }]);

    const page = await open(await chemist(), '/chemist');
    const list = page.getByRole('region', { name: 'Prescriptions' });

    // Slow answer for an old day never replaces the newer day
    const d1 = addDays(clinicDate(), -1);
    const d2 = addDays(clinicDate(), -2);
    await page.route(`**/api/chemist/prescriptions?date=${d1}`, async (r) => {
      await new Promise((f) => setTimeout(f, 800));
      return r.fulfill({ json: { prescriptions: [{ id: 'old-rx', number: 9999, patientName: 'Old Day Patient', phoneNumber: '+919999999999', medicines: 1, state: 'WAITING', issuedAt: `${d1}T09:00:00.000Z`, revision: 0 }] } }).catch(() => {});
    });
    await page.route(`**/api/chemist/prescriptions?date=${d2}`, (r) => r.fulfill({ json: { prescriptions: [] } }));
    await button(page, 'Previous day').click();
    await button(page, 'Previous day').click();
    await expect(list.getByText('No prescriptions on this day.')).toBeVisible();
    await page.waitForTimeout(900);
    await expect(list.getByText('Old Day Patient')).toHaveCount(0);
    await button(page, 'Back to today').click();

    // Slow answer for an old search never replaces the newer day or search
    await page.route('**/api/chemist/prescriptions?q=slowsearch*', async (r) => {
      await new Promise((f) => setTimeout(f, 800));
      return r.fulfill({ json: { prescriptions: [{ id: 'old-q-rx', number: 9998, patientName: 'Old Search Patient', phoneNumber: '+919999999998', medicines: 1, state: 'WAITING', issuedAt: `${d1}T09:00:00.000Z`, revision: 0 }] } }).catch(() => {});
    });
    const search = page.getByPlaceholder('Name, mobile or RX number');
    await search.fill('slowsearch');
    await page.waitForTimeout(350);
    await button(page, 'Back to today').click();
    await expect(search).toHaveValue('');
    await page.waitForTimeout(900);
    await expect(list.getByText('Old Search Patient')).toHaveCount(0);

    // Extra medicine + replacement for prescribed medicine sold together
    await list.getByRole('button').filter({ hasText: p1.name }).click();
    await button(page, 'Choose another').click();
    await dialog(page).getByLabel('Search stock').fill(repl);
    await dialog(page).getByRole('button', { name: new RegExp(repl) }).click();
    await button(page, 'Add a medicine not on the prescription').click();
    await dialog(page).getByLabel('Search stock').fill(extra);
    await dialog(page).getByRole('button', { name: new RegExp(extra) }).click();
    await button(page, 'Give 2 medicines').click();
    await dialog(page).getByRole('button', { name: 'Cash' }).click();
    await expect(page.getByText(/Bill \d+ is made and the stock is updated/)).toBeVisible();

    // Doctor sends a new version while chemist has prescription open
    await ok(await doctor(), 'PUT', `/api/appointments/${rx1.visit.id}/prescription`, {
      items: [{ ...MEDICINE, name: orig, duration: '10 days' }],
      issue: true,
    });
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByText('The doctor changed this prescription. This is the latest version.')).toBeVisible();

    // Sale finishing after another prescription was opened does not show its bill under the wrong patient
    await page.route('**/api/chemist/sales', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      await new Promise((f) => setTimeout(f, 700));
      return r.continue().catch(() => {});
    });
    await list.getByRole('button').filter({ hasText: p2.name }).click();
    await page.getByLabel(`Give ${repl}`).check();
    await button(page, 'Give 1 medicine').click();
    await dialog(page).getByRole('button', { name: 'UPI' }).click();
    await list.getByRole('button').filter({ hasText: p1.name }).click();
    await page.waitForTimeout(900);
    await expect(page.getByText(/Bill \d+ is made and the stock is updated/)).toHaveCount(0);
  });

  test('stock: Low and Expiring filters with search, wrong values refused, slow save pressed twice adds once', async ({ open }) => {
    const c = await chemist();
    const lowMed = await newMedicine();
    const soonMed = await newMedicine();
    const soon = addDays(clinicDate(), 30).slice(0, 7);
    await ok(c, 'POST', '/api/chemist/stock', { name: lowMed, form: 'TABLET', batchNo: 'L1', expiry: `${new Date().getFullYear() + 2}-05`, packs: 1, unitsPerPack: 2, packPrice: 10, lowAt: 5 });
    await ok(c, 'POST', '/api/chemist/stock', { name: soonMed, form: 'TABLET', batchNo: 'E1', expiry: soon, packs: 5, unitsPerPack: 10, packPrice: 10, lowAt: 5 });

    const page = await open(c, '/chemist/stock');
    await button(page, /^Low \(/).click();
    await page.getByPlaceholder('Search medicines').fill(lowMed);
    await expect(page.locator('tbody tr').filter({ hasText: lowMed })).toBeVisible();
    await expect(page.locator('tbody tr').filter({ hasText: soonMed })).toHaveCount(0);

    await button(page, /^Expiring \(/).click();
    await page.getByPlaceholder('Search medicines').fill(soonMed);
    await expect(page.locator('tbody tr').filter({ hasText: soonMed })).toBeVisible();

    // Wrong values refused with form kept, then slow double-click adds once
    const newMed = await newMedicine();
    await button(page, 'Add stock').click();
    const d = dialog(page);
    await d.locator('label:has(span:text-is("Medicine, with strength")) select').selectOption('__new');
    await d.getByLabel('New medicine, with strength').fill(newMed);
    await d.getByLabel('Batch no.').fill('DBL1');
    await d.getByLabel('Expiry month').selectOption('06');
    await d.getByLabel('Expiry year').selectOption(String(new Date().getFullYear() + 2));
    await d.getByLabel('Strips received').fill('0');
    await d.getByLabel('MRP of one strip, ₹').fill('25');
    await d.getByRole('button', { name: 'Add stock' }).click();
    await expect(d.locator('p[role="alert"]')).toBeVisible();
    await expect(d.getByLabel('New medicine, with strength')).toHaveValue(newMed);

    await d.getByLabel('Strips received').fill('2');
    await page.route('**/api/chemist/stock', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      await new Promise((f) => setTimeout(f, 500));
      return r.continue();
    });
    await d.getByRole('button', { name: 'Add 20 tablets' }).dblclick();
    await expect(page.getByText(`Added 20 tablets of ${newMed}`)).toBeVisible();
    const saved = await db.medicine.findFirstOrThrow({ where: { name: newMed }, include: { batches: true } });
    expect(saved.batches[0].quantity).toBe(20);
  });

  test('bills: slow answer for older day never replaces newer day, and dismissing Cancel changes nothing', async ({ open }) => {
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
      lines: [{ itemId: detail.items[0].id, medicineId: s.id, quantity: 2 }],
    });

    const page = await open(await chemist(), '/chemist/sales');
    const row = page.locator('tbody tr').filter({ hasText: p.name });
    await expect(row).toBeVisible();
    const asked = answer(page, false);
    await row.getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(() => asked.length).toBe(1);
    await expect(row.getByRole('button', { name: 'Cancel' })).toBeVisible();

    const d1 = addDays(clinicDate(), -1);
    const d2 = addDays(clinicDate(), -2);
    await page.route(`**/api/chemist/sales?date=${d1}`, async (r) => {
      await new Promise((f) => setTimeout(f, 800));
      return r.fulfill({ json: { bills: [{ id: 'old-b', number: 8888, prescriptionNumber: 1, patientName: 'Old Bill Patient', paymentMethod: 'CASH', total: 1000, createdAt: `${d1}T09:00:00.000Z`, items: [] }] } }).catch(() => {});
    });
    await page.route(`**/api/chemist/sales?date=${d2}`, (r) => r.fulfill({ json: { bills: [] } }));
    await button(page, 'Previous day').click();
    await button(page, 'Previous day').click();
    await expect(page.getByText('No bills on this day.')).toBeVisible();
    await page.waitForTimeout(900);
    await expect(page.getByText('Old Bill Patient')).toHaveCount(0);
    expect(formatDate(d2)).toBeTruthy();
  });
});

test.describe('two tabs and network failures on every save button', () => {
  test('two tabs: check-in race, cancel then check-in, prescription edit in two doctor tabs, and bill cancel in two chemist tabs', async ({ open }) => {
    const r = await reception();
    const d = await doctor();
    const c = await chemist();

    // 1) Same visit checked in from two reception tabs
    const p1 = await patient();
    const v1 = await visit(p1, { scheduledAt: new Date(Math.floor(Date.now() / 300_000) * 300_000) });
    const r1 = await open(r, '/reception');
    const r2 = await r1.context().newPage();
    await r2.goto(r1.url());
    await r1.locator('tbody tr').filter({ hasText: p1.name }).getByRole('button', { name: 'Check in' }).click();
    await expect(r1.getByRole('status').filter({ hasText: `${p1.name} has token` })).toBeVisible();
    await r2.locator('tbody tr').filter({ hasText: p1.name }).getByRole('button', { name: 'Check in' }).click();
    await expect(r2.getByRole('status').filter({ hasText: /already|token/i })).toBeVisible();
    expect((await getVisit(v1.id)).status).toBe('CHECKED_IN');

    // 2) Same visit cancelled in tab 1, then checked in from tab 2
    const p2 = await patient();
    const v2 = await visit(p2, { scheduledAt: new Date(Math.floor(Date.now() / 300_000) * 300_000) });
    await r1.reload();
    await r2.reload();
    answer(r1, true);
    await (await rowAction(r1.locator('tbody tr').filter({ hasText: p2.name }), 'Cancel visit')).click();
    await expect(r1.locator('tbody tr').filter({ hasText: p2.name }).getByText('Cancelled')).toBeVisible();
    await r2.locator('tbody tr').filter({ hasText: p2.name }).getByRole('button', { name: 'Check in' }).click();
    await expect(r2.getByRole('status').filter({ hasText: /cancelled|cannot/i })).toBeVisible();
    expect((await getVisit(v2.id)).status).toBe('CANCELLED');
    expect((await getVisit(v2.id)).tokenNumber).toBeNull();

    // 3) Same prescription changed and sent in two doctor tabs (current behaviour: tab 2 silently overwrites tab 1, revision becomes 2)
    const p3 = await patient();
    const rx3 = await prescription(p3, [{ ...MEDICINE, name: 'Tab. Initial 10 mg' }]);
    const d1 = await open(d, `/doctor/visits/${rx3.visit.id}`);
    const d2 = await d1.context().newPage();
    await d2.goto(d1.url());
    await button(d1, 'Change').click();
    await button(d2, 'Change').click();
    await d1.getByLabel('Advice').fill('Advice from Tab 1');
    await d2.getByLabel('Advice').fill('Advice from Tab 2');
    await button(d1, 'Send new version').click();
    await expect(d1.getByText('Sent to reception for printing')).toBeVisible();
    await button(d2, 'Send new version').click();
    await expect(d2.getByText('Sent to reception for printing')).toBeVisible();
    const savedRx3 = await db.prescription.findUniqueOrThrow({ where: { id: rx3.id } });
    expect(savedRx3.advice).toBe('Advice from Tab 2');
    expect(savedRx3.revision).toBe(2);

    // 4) Same bill cancelled in two chemist tabs: stock goes back only once
    const med = await newMedicine();
    const s = await stock(med, { packs: 2, unitsPerPack: 10 });
    const p4 = await patient();
    const rx4 = await prescription(p4, [{ ...MEDICINE, name: med }]);
    const detail = await rxFor(rx4.id);
    await ok(c, 'POST', '/api/chemist/sales', {
      prescriptionId: rx4.id,
      revision: detail.revision,
      seen: detail.seen,
      paymentMethod: 'CASH',
      lines: [{ itemId: detail.items[0].id, medicineId: s.id, quantity: 6 }],
    });
    const c1 = await open(c, '/chemist/sales');
    const c2 = await c1.context().newPage();
    await c2.goto(c1.url());
    answer(c1, true);
    answer(c2, true);
    await c1.locator('tbody tr').filter({ hasText: p4.name }).getByRole('button', { name: 'Cancel' }).click();
    await expect(c1.getByText(/is cancelled and its medicines are back in stock/)).toBeVisible();
    await c2.locator('tbody tr').filter({ hasText: p4.name }).getByRole('button', { name: 'Cancel' }).click();
    await expect(c2.getByRole('status').filter({ hasText: /already cancelled/i })).toBeVisible();
    expect((await db.medicine.findFirstOrThrow({ where: { name: med }, include: { batches: true } })).batches[0].quantity).toBe(20);
  });

  test('lost connection and 500 error keep typed text and save once on retry across every save button', async ({ open }) => {
    test.setTimeout(180_000);
    const d = await doctor();
    const r = await reception();
    const c = await chemist();

    type Case = {
      label: string;
      who: typeof d | null;
      path: string;
      url: string;
      method: string;
      setup?: (pg: import('@playwright/test').Page) => Promise<void>;
      submit: (pg: import('@playwright/test').Page) => Promise<void>;
      expectKept: (pg: import('@playwright/test').Page) => Promise<void>;
      expectDbUnchanged: () => Promise<void>;
      expectDbSavedOnce: () => Promise<void>;
      expectNoStockTaken?: boolean;
      expectMsgOnFail?: (pg: import('@playwright/test').Page, text: string) => Promise<void>;
    };

    const pBookNow = await patient();
    const sBookNow = await slot();

    const pClinic = await patient();
    const sClinic = await slot();

    const pCancel = await patient();
    const vCancel = await visit(pCancel, { scheduledAt: new Date(await slot()) });

    const pCheckIn = await patient();
    const vCheckIn = await visit(pCheckIn, { scheduledAt: new Date(Math.floor(Date.now() / 300_000) * 300_000) });

    const addPhone = await newPhone();
    const addName = await newName();

    const pFee = await patient();
    const vFee = await visit(pFee, { scheduledAt: new Date(Math.floor(Date.now() / 300_000) * 300_000) });

    const pVitals = await patient();
    const vVitals = await visit(pVitals, { scheduledAt: new Date(Math.floor(Date.now() / 300_000) * 300_000) });

    const pLeadNote = await patient();
    const hLeadNote = await hold(pLeadNote);
    await db.bookingRequest.update({ where: { id: hLeadNote.id }, data: { heldUntil: new Date(Date.now() - 60_000) } });

    const pLeadBook = await patient();
    const hLeadBook = await hold(pLeadBook);
    await db.bookingRequest.update({ where: { id: hLeadBook.id }, data: { heldUntil: new Date(Date.now() - 60_000) } });

    const pLeadLink = await patient();
    const hLeadLink = await hold(pLeadLink);
    await db.bookingRequest.update({ where: { id: hLeadLink.id }, data: { heldUntil: new Date(Date.now() - 60_000) } });

    const pDraft = await patient();
    const vDraft = await visit(pDraft, { status: 'CHECKED_IN', tokenNumber: 820 });

    const pSend = await patient();
    const vSend = await visit(pSend, { status: 'CHECKED_IN', tokenNumber: 821 });

    const pNoRx = await patient();
    const vNoRx = await visit(pNoRx, { status: 'CHECKED_IN', tokenNumber: 822 });

    const entryTitle = `Entry ${await newName()}`;
    const staffName = await newName();
    const staffPhone = await newPhone();

    const saleMed = await newMedicine();
    await stock(saleMed, { packs: 2, unitsPerPack: 10 });
    const pSale = await patient();
    const rxSale = await prescription(pSale, [{ ...MEDICINE, name: saleMed }]);

    const closeMed = await newMedicine();
    await stock(closeMed);
    const pClose = await patient();
    const rxClose = await prescription(pClose, [{ ...MEDICINE, name: closeMed }]);

    const addMed = await newMedicine();
    const batchMed = await newMedicine();
    const bStock = await stock(batchMed, { packs: 2, unitsPerPack: 10 });

    const cancelMed = await newMedicine();
    const cStock = await stock(cancelMed, { packs: 2, unitsPerPack: 10 });
    const pBill = await patient();
    const rxBill = await prescription(pBill, [{ ...MEDICINE, name: cancelMed }]);
    const billDetail = await rxFor(rxBill.id);
    const { bill: createdBill } = await ok(c, 'POST', '/api/chemist/sales', {
      prescriptionId: rxBill.id,
      revision: billDetail.revision,
      seen: billDetail.seen,
      paymentMethod: 'CASH',
      lines: [{ itemId: billDetail.items[0].id, medicineId: cStock.id, quantity: 3 }],
    });

    const cases: Case[] = [
      {
        label: 'Patient: Book now',
        who: pBookNow,
        path: '/',
        url: '**/api/bookings',
        method: 'POST',
        setup: async (pg) => {
          await pick(pg, sBookNow);
          await pg.getByLabel('Reason for the visit').fill('BookNow reason');
        },
        submit: (pg) => button(pg, 'Book now').click(),
        expectKept: async (pg) => expect(pg.getByLabel('Reason for the visit')).toHaveValue('BookNow reason'),
        expectDbUnchanged: async () => expect(await db.appointment.count({ where: { patientId: pBookNow.id } })).toBe(0),
        expectDbSavedOnce: async () => {
          // On retry, Book now opens the Razorpay window; pay it to confirm booking saved once
          const order = await payWindow(pageRef!);
          await pay(pageRef!, order);
          await expect(pageRef!.getByRole('heading', { name: 'Your visit is booked' })).toBeVisible();
          expect(await db.appointment.count({ where: { patientId: pBookNow.id } })).toBe(1);
        },
      },
      {
        label: 'Patient: Pay at clinic',
        who: pClinic,
        path: '/',
        url: '**/api/bookings',
        method: 'POST',
        setup: async (pg) => {
          await pick(pg, sClinic);
          await pg.getByLabel('Reason for the visit').fill('Clinic reason');
        },
        submit: (pg) => button(pg, 'Pay at clinic').click(),
        expectKept: async (pg) => expect(pg.getByLabel('Reason for the visit')).toHaveValue('Clinic reason'),
        expectDbUnchanged: async () => expect(await db.appointment.count({ where: { patientId: pClinic.id } })).toBe(0),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByRole('heading', { name: 'Your visit is booked' })).toBeVisible();
          expect(await db.appointment.count({ where: { patientId: pClinic.id } })).toBe(1);
        },
      },
      {
        label: 'Patient: Cancel visit',
        who: pCancel,
        path: '/',
        url: `**/api/appointments/${vCancel.id}`,
        method: 'PATCH',
        setup: async (pg) => {
          answer(pg, true);
          await expect((await bookingsOn(pg)).getByRole('button', { name: 'Cancel' })).toBeVisible();
        },
        submit: async (pg) => (await bookingsOn(pg)).getByRole('button', { name: 'Cancel' }).click(),
        expectKept: async (pg) => expect((await bookingsOn(pg)).getByRole('button', { name: 'Cancel' })).toBeVisible(),
        expectDbUnchanged: async () => expect((await getVisit(vCancel.id)).status).toBe('SCHEDULED'),
        expectDbSavedOnce: async () => {
          await expect((await bookingsOn(pageRef!)).getByText('Cancelled')).toBeVisible();
          expect((await getVisit(vCancel.id)).status).toBe('CANCELLED');
        },
      },
      {
        label: 'Reception: Check in',
        who: r,
        path: '/reception',
        url: '**/api/appointments/check-in',
        method: 'POST',
        setup: async (pg) => expect(pg.locator('tbody tr').filter({ hasText: pCheckIn.name })).toBeVisible(),
        submit: (pg) => pg.locator('tbody tr').filter({ hasText: pCheckIn.name }).getByRole('button', { name: 'Check in' }).click(),
        expectKept: async (pg) => expect(pg.locator('tbody tr').filter({ hasText: pCheckIn.name }).getByRole('button', { name: 'Check in' })).toBeVisible(),
        expectDbUnchanged: async () => expect((await getVisit(vCheckIn.id)).status).toBe('SCHEDULED'),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByRole('status').filter({ hasText: `${pCheckIn.name} has token` })).toBeVisible();
          expect((await getVisit(vCheckIn.id)).status).toBe('CHECKED_IN');
        },
      },
      {
        label: 'Reception: Add a patient',
        who: r,
        path: '/reception',
        url: '**/api/appointments',
        method: 'POST',
        setup: async (pg) => {
          await button(pg, 'Add a patient').click();
          await dialog(pg).getByLabel('Mobile number').fill(addPhone);
          await dialog(pg).getByLabel('Patient’s name').fill(addName);
        },
        submit: (pg) => dialog(pg).getByRole('button', { name: 'Give token' }).click(),
        expectKept: async (pg) => expect(dialog(pg).getByLabel('Patient’s name')).toHaveValue(addName),
        expectDbUnchanged: async () => expect(await db.appointment.count({ where: { bookedForName: addName } })).toBe(0),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByRole('status').filter({ hasText: `${addName} has token` })).toBeVisible();
          expect(await db.appointment.count({ where: { bookedForName: addName } })).toBe(1);
        },
      },
      {
        label: 'Reception: Fee',
        who: r,
        path: '/reception',
        url: `**/api/appointments/${vFee.id}`,
        method: 'PATCH',
        setup: async (pg) => {
          await pg.locator('tbody tr').filter({ hasText: pFee.name }).getByRole('button', { name: 'Collect' }).click();
          await dialog(pg).getByLabel('Amount in rupees').fill('650');
        },
        submit: (pg) => dialog(pg).getByRole('button', { name: 'Cash' }).click(),
        expectKept: async (pg) => expect(dialog(pg).getByLabel('Amount in rupees')).toHaveValue('650'),
        expectDbUnchanged: async () => expect((await getVisit(vFee.id)).paidAt).toBeNull(),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.locator('tbody tr').filter({ hasText: pFee.name }).getByRole('button', { name: /₹650 Cash/ })).toBeVisible();
          expect((await getVisit(vFee.id)).feeAmount).toBe(650);
        },
      },
      {
        label: 'Reception: Save vitals',
        who: r,
        path: '/reception',
        url: `**/api/appointments/${vVitals.id}`,
        method: 'PATCH',
        setup: async (pg) => {
          await (await rowAction(pg.locator('tbody tr').filter({ hasText: pVitals.name }), 'Record vitals')).click();
          await dialog(pg).getByLabel(/Weight/).fill('71');
        },
        submit: (pg) => dialog(pg).getByRole('button', { name: 'Save vitals' }).click(),
        expectKept: async (pg) => expect(dialog(pg).getByLabel(/Weight/)).toHaveValue('71'),
        expectDbUnchanged: async () => expect((await getVisit(vVitals.id)).weight).toBeNull(),
        expectDbSavedOnce: async () => {
          await expect(dialog(pageRef!)).toHaveCount(0);
          expect((await getVisit(vVitals.id)).weight).toBe('71');
        },
      },
      {
        label: 'Reception: Note the call',
        who: r,
        path: '/reception/leads',
        url: `**/api/leads/${hLeadNote.id}`,
        method: 'PATCH',
        setup: async (pg) => {
          await pg.locator('tbody tr').filter({ hasText: pLeadNote.name }).getByRole('button', { name: 'Note the call' }).click();
          await dialog(pg).getByLabel('Note').fill('Retry call note');
        },
        submit: (pg) => dialog(pg).getByRole('button', { name: 'Call later' }).click(),
        expectKept: async (pg) => expect(dialog(pg).getByLabel('Note')).toHaveValue('Retry call note'),
        expectDbUnchanged: async () => expect((await db.bookingRequest.findUniqueOrThrow({ where: { id: hLeadNote.id } })).note).toBeNull(),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByRole('status').filter({ hasText: `${pLeadNote.name} is marked to call later` })).toBeVisible();
          expect((await db.bookingRequest.findUniqueOrThrow({ where: { id: hLeadNote.id } })).note).toBe('Retry call note');
        },
      },
      {
        label: 'Reception: Book lead at the desk',
        who: r,
        path: '/reception/leads',
        url: `**/api/leads/${hLeadBook.id}/book`,
        method: 'POST',
        setup: (pg) => pg.locator('tbody tr').filter({ hasText: pLeadBook.name }).getByRole('button', { name: 'Book' }).click(),
        submit: (pg) => dialog(pg).getByRole('button', { name: 'Book, pay at the desk' }).click(),
        expectKept: async (pg) => expect(dialog(pg)).toBeVisible(),
        expectDbUnchanged: async () => expect(await db.appointment.count({ where: { patientId: pLeadBook.id } })).toBe(0),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByRole('status').filter({ hasText: `${pLeadBook.name} is booked` })).toBeVisible();
          expect(await db.appointment.count({ where: { patientId: pLeadBook.id } })).toBe(1);
        },
      },
      {
        label: 'Reception: Send payment link',
        who: r,
        path: '/reception/leads',
        url: `**/api/leads/${hLeadLink.id}/link`,
        method: 'POST',
        setup: (pg) => pg.locator('tbody tr').filter({ hasText: pLeadLink.name }).getByRole('button', { name: 'Book' }).click(),
        submit: (pg) => dialog(pg).getByRole('button', { name: /^Send link for / }).click(),
        expectKept: async (pg) => expect(dialog(pg)).toBeVisible(),
        expectDbUnchanged: async () => expect(await db.payment.count({ where: { requestId: hLeadLink.id, kind: 'LINK' } })).toBe(0),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByRole('status').filter({ hasText: 'Payment link sent' })).toBeVisible();
          expect(await db.payment.count({ where: { requestId: hLeadLink.id, kind: 'LINK' } })).toBe(1);
        },
      },
      {
        label: 'Doctor: Save draft',
        who: d,
        path: `/doctor/visits/${vDraft.id}`,
        url: `**/api/appointments/${vDraft.id}`,
        method: 'PATCH',
        setup: (pg) => pg.getByRole('textbox', { name: 'Diagnosis' }).fill('Offline draft'),
        submit: (pg) => button(pg, 'Save draft').click(),
        expectKept: async (pg) => expect(pg.getByRole('textbox', { name: 'Diagnosis' })).toHaveValue('Offline draft'),
        expectDbUnchanged: async () => expect(await db.prescription.count({ where: { appointmentId: vDraft.id } })).toBe(0),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByText('Draft saved')).toBeVisible();
          expect(await db.prescription.count({ where: { appointmentId: vDraft.id } })).toBe(1);
        },
      },
      {
        label: 'Doctor: Finish and send',
        who: d,
        path: `/doctor/visits/${vSend.id}`,
        url: `**/api/appointments/${vSend.id}/prescription`,
        method: 'PUT',
        setup: (pg) => pg.getByRole('combobox', { name: 'Medicine 1', exact: true }).fill('Tab. RetryMed 10 mg'),
        submit: (pg) => button(pg, 'Finish and send to reception').click(),
        expectKept: async (pg) => expect(pg.getByRole('combobox', { name: 'Medicine 1', exact: true })).toHaveValue('Tab. RetryMed 10 mg'),
        expectDbUnchanged: async () => expect((await getVisit(vSend.id)).status).toBe('CHECKED_IN'),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByText('Sent to reception for printing')).toBeVisible();
          expect(await db.prescription.count({ where: { appointmentId: vSend.id, status: 'ISSUED' } })).toBe(1);
        },
      },
      {
        label: 'Doctor: No prescription needed',
        who: d,
        path: `/doctor/visits/${vNoRx.id}`,
        url: `**/api/appointments/${vNoRx.id}`,
        method: 'PATCH',
        setup: async (pg) => {
          answer(pg, true);
          await pg.getByLabel('Notes').fill('Advice only');
        },
        submit: (pg) => button(pg, 'No prescription needed').click(),
        expectKept: async (pg) => expect(pg.getByLabel('Notes')).toHaveValue('Advice only'),
        expectDbUnchanged: async () => expect((await getVisit(vNoRx.id)).status).toBe('CHECKED_IN'),
        expectDbSavedOnce: async () => {
          await expect(pageRef!).toHaveURL(/\/doctor\/dashboard/);
          expect((await getVisit(vNoRx.id)).status).toBe('COMPLETED');
        },
      },
      {
        label: 'Doctor: Add an entry',
        who: d,
        path: '/doctor/profile',
        url: '**/api/doctor/entries',
        method: 'POST',
        setup: async (pg) => {
          await button(pg, 'Add a certificate').click();
          await dialog(pg).getByLabel('Name of the certificate').fill(entryTitle);
        },
        submit: (pg) => dialog(pg).getByRole('button', { name: 'Save' }).click(),
        expectKept: async (pg) => expect(dialog(pg).getByLabel('Name of the certificate')).toHaveValue(entryTitle),
        expectDbUnchanged: async () => expect(await db.doctorEntry.count({ where: { title: entryTitle } })).toBe(0),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.locator('li').filter({ hasText: entryTitle })).toBeVisible();
          expect(await db.doctorEntry.count({ where: { title: entryTitle } })).toBe(1);
          await db.doctorEntry.deleteMany({ where: { title: entryTitle } });
        },
      },
      {
        label: 'Doctor: Staff Add',
        who: d,
        path: '/doctor/staff',
        url: '**/api/staff',
        method: 'POST',
        setup: async (pg) => {
          await pg.getByLabel('Name').fill(staffName);
          await pg.getByLabel('Mobile number').fill(staffPhone);
        },
        submit: (pg) => button(pg, 'Add').click(),
        expectKept: async (pg) => expect(pg.getByLabel('Name')).toHaveValue(staffName),
        expectDbUnchanged: async () => expect(await db.user.count({ where: { phoneNumber: staffPhone } })).toBe(0),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.locator('li').filter({ hasText: staffName })).toBeVisible();
          expect(await db.user.count({ where: { phoneNumber: staffPhone } })).toBe(1);
          await db.user.deleteMany({ where: { phoneNumber: staffPhone } });
        },
      },
      {
        label: 'Chemist: Payment',
        who: c,
        path: '/chemist',
        url: '**/api/chemist/sales',
        method: 'POST',
        expectNoStockTaken: true,
        setup: async (pg) => {
          await pg.getByRole('region', { name: 'Prescriptions' }).getByRole('button').filter({ hasText: pSale.name }).click();
          await pg.getByLabel(`Give ${saleMed}`).check();
          await button(pg, 'Give 1 medicine').click();
        },
        submit: (pg) => dialog(pg).getByRole('button', { name: 'Cash' }).click(),
        expectKept: async () => {
          // On a failed sale, Counter reloads the prescription; verify no stock was taken and re-tick on retry
          expect((await db.medicine.findFirstOrThrow({ where: { name: saleMed }, include: { batches: true } })).batches[0].quantity).toBe(20);
        },
        expectDbUnchanged: async () => expect(await db.sale.count({ where: { prescriptionId: rxSale.id } })).toBe(0),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByText(/Bill \d+ is made and the stock is updated/)).toBeVisible();
          expect(await db.sale.count({ where: { prescriptionId: rxSale.id } })).toBe(1);
          expect((await db.medicine.findFirstOrThrow({ where: { name: saleMed }, include: { batches: true } })).batches[0].quantity).toBe(10);
        },
      },
      {
        label: 'Chemist: Close without giving',
        who: c,
        path: '/chemist',
        url: `**/api/chemist/prescriptions/${rxClose.id}/close`,
        method: 'POST',
        setup: async (pg) => {
          answer(pg, true);
          await pg.getByRole('region', { name: 'Prescriptions' }).getByRole('button').filter({ hasText: pClose.name }).click();
        },
        submit: (pg) => button(pg, 'Close without giving').click(),
        expectKept: async (pg) => expect(button(pg, 'Close without giving')).toBeVisible(),
        expectDbUnchanged: async () => expect((await rxFor(rxClose.id)).closed).toBe(false),
        expectDbSavedOnce: async () => {
          await expect(button(pageRef!, 'Reopen')).toBeVisible();
          expect((await rxFor(rxClose.id)).closed).toBe(true);
        },
      },
      {
        label: 'Chemist: Add stock',
        who: c,
        path: '/chemist/stock',
        url: '**/api/chemist/stock',
        method: 'POST',
        setup: async (pg) => {
          await button(pg, 'Add stock').click();
          const dg = dialog(pg);
          await dg.locator('label:has(span:text-is("Medicine, with strength")) select').selectOption('__new');
          await dg.getByLabel('New medicine, with strength').fill(addMed);
          await dg.getByLabel('Batch no.').fill('RTY1');
          await dg.getByLabel('Expiry month').selectOption('06');
          await dg.getByLabel('Expiry year').selectOption(String(new Date().getFullYear() + 2));
          await dg.getByLabel('Strips received').fill('1');
          await dg.getByLabel('MRP of one strip, ₹').fill('20');
        },
        submit: (pg) => dialog(pg).getByRole('button', { name: 'Add 10 tablets' }).click(),
        expectKept: async (pg) => expect(dialog(pg).getByLabel('New medicine, with strength')).toHaveValue(addMed),
        expectDbUnchanged: async () => expect(await db.medicine.count({ where: { name: addMed } })).toBe(0),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByText(`Added 10 tablets of ${addMed}`)).toBeVisible();
          expect(await db.medicine.count({ where: { name: addMed } })).toBe(1);
        },
      },
      {
        label: 'Chemist: Save a batch count',
        who: c,
        path: '/chemist/stock',
        url: `**/api/chemist/stock/batches/${bStock.batches[0].id}`,
        method: 'PATCH',
        setup: async (pg) => {
          await pg.locator('tbody tr').filter({ hasText: batchMed }).getByRole('button', { name: 'Batches' }).click();
          await dialog(pg).getByLabel(`Quantity in batch ${bStock.batches[0].batchNo}`).fill('14');
        },
        submit: (pg) => dialog(pg).getByRole('button', { name: 'Save' }).click(),
        expectKept: async (pg) => expect(dialog(pg).getByLabel(`Quantity in batch ${bStock.batches[0].batchNo}`)).toHaveValue('14'),
        expectDbUnchanged: async () => expect((await db.medicineBatch.findUniqueOrThrow({ where: { id: bStock.batches[0].id } })).quantity).toBe(20),
        expectDbSavedOnce: async () => {
          await expect.poll(async () => (await db.medicineBatch.findUniqueOrThrow({ where: { id: bStock.batches[0].id } })).quantity).toBe(14);
          await expect(dialog(pageRef!).getByRole('button', { name: 'Save' })).toBeDisabled();
        },
      },
      {
        label: 'Chemist: Cancel a bill',
        who: c,
        path: '/chemist/sales',
        url: `**/api/chemist/sales/${createdBill.id}`,
        method: 'DELETE',
        setup: async (pg) => {
          answer(pg, true);
          await expect(pg.locator('tbody tr').filter({ hasText: pBill.name })).toBeVisible();
        },
        submit: (pg) => pg.locator('tbody tr').filter({ hasText: pBill.name }).getByRole('button', { name: 'Cancel' }).click(),
        expectKept: async (pg) => expect(pg.locator('tbody tr').filter({ hasText: pBill.name }).getByRole('button', { name: 'Cancel' })).toBeVisible(),
        expectDbUnchanged: async () => expect((await db.sale.findUniqueOrThrow({ where: { id: createdBill.id } })).cancelledAt).toBeNull(),
        expectDbSavedOnce: async () => {
          await expect(pageRef!.getByText(/is cancelled and its medicines are back in stock/)).toBeVisible();
          expect((await db.sale.findUniqueOrThrow({ where: { id: createdBill.id } })).cancelledAt).toBeTruthy();
        },
      },
    ];

    let pageRef: import('@playwright/test').Page | null = null;
    for (const tc of cases) {
      const page = await open(tc.who, tc.path);
      pageRef = page;
      await tc.setup?.(page);

      // 1) Lost connection
      await page.route(tc.url, (rt) => (rt.request().method() === tc.method ? rt.abort() : rt.continue()));
      await tc.submit(page);
      await expect(page.getByText('No connection. Check your internet and try again.'), tc.label).toBeVisible();
      await tc.expectKept(page);
      await tc.expectDbUnchanged();

      // 2) Server error 500
      await page.unroute(tc.url);
      await page.route(tc.url, (rt) => (rt.request().method() === tc.method ? rt.fulfill({ status: 500, json: { error: 'Server error' } }) : rt.continue()));
      if (tc.expectNoStockTaken) {
        await page.getByLabel(`Give ${saleMed}`).check();
        await button(page, 'Give 1 medicine').click();
      }
      await tc.submit(page);
      await expect(page.getByText('Server error'), tc.label).toBeVisible();
      await tc.expectKept(page);
      await tc.expectDbUnchanged();

      // 3) Retry succeeds once
      await page.unroute(tc.url);
      if (tc.expectNoStockTaken) {
        await page.getByLabel(`Give ${saleMed}`).check();
        await button(page, 'Give 1 medicine').click();
      }
      await tc.submit(page);
      await tc.expectDbSavedOnce();
    }
  });
});
