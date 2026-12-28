import { PNG, answer, button, db, dialog, doctor, expect, getVisit, newName, newPhone, ok, otherDoctor, patient, prescription, reception, signIn, test, visit } from './lib';

test.describe('visit screen and unsaved writing', () => {
  test('type a draft, open another page, come back: writing is restored with a message', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 601 });
    const page = await open(await doctor(), `/doctor/visits/${v.id}`);
    await expect(page.getByLabel('Diagnosis')).toBeVisible();
    await page.getByLabel('Diagnosis').fill('Viral fever');
    await page.getByLabel('Notes').fill('Rest for 3 days');
    await page.getByRole('link', { name: 'Today', exact: true }).click();
    await expect(page).toHaveURL(/\/doctor\/dashboard/);
    await page.goBack();
    await expect(page.getByText('Your unsaved changes are back. Save or send them when you are ready.')).toBeVisible();
    await expect(page.getByLabel('Diagnosis')).toHaveValue('Viral fever');
    await expect(page.getByLabel('Notes')).toHaveValue('Rest for 3 days');
  });

  test('if the visit changed elsewhere meanwhile, unsaved text is not restored and a message says so', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 602 });
    const d = await doctor();
    const page = await open(d, `/doctor/visits/${v.id}`);
    await page.getByLabel('Diagnosis').fill('My unsaved text');
    await page.getByRole('link', { name: 'Today', exact: true }).click();
    await expect(page).toHaveURL(/\/doctor\/dashboard/);

    await ok(d, 'PATCH', `/api/appointments/${v.id}`, { doctorNotes: 'Changed elsewhere' });
    await page.goBack();
    await expect(page.getByText('This visit was changed somewhere else, so your unsaved changes were not kept.')).toBeVisible();
    await expect(page.getByLabel('Diagnosis')).toHaveValue('');
    await expect(page.getByLabel('Notes')).toHaveValue('Changed elsewhere');
  });

  test('another doctor signing in never sees the first doctor’s unsaved draft', async ({ open }) => {
    const p = await patient();
    const d1 = await doctor();
    const d2 = await otherDoctor();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 603 });
    const page = await open(d1, `/doctor/visits/${v.id}`);
    await expect(page.getByLabel('Diagnosis')).toBeVisible();
    await page.getByLabel('Diagnosis').fill('Private draft');
    await page.getByRole('link', { name: 'Today', exact: true }).click();
    await expect(page).toHaveURL(/\/doctor\/dashboard/);
    await button(page, 'Sign out').click();

    // Doctor 2 signs in in the SAME tab (no reload) and opens the same visit via in-app routing
    await signIn(page, d2.phoneNumber);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate((id) => (window as unknown as { next?: { router?: { push: (u: string) => void } } }).next?.router?.push(`/doctor/visits/${id}`), v.id);
    await expect(page).toHaveURL(new RegExp(`/doctor/visits/${v.id}`));
    await expect(page.getByText(/cannot|access|not found|Something went wrong|do not have/i)).toBeVisible();
    await expect(page.getByText('Private draft')).toHaveCount(0);

    // Doctor 2 signs out, Doctor 1 signs back in in the SAME tab: draft is restored
    await button(page, 'Sign out').click();
    await signIn(page, d1.phoneNumber);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate((id) => (window as unknown as { next?: { router?: { push: (u: string) => void } } }).next?.router?.push(`/doctor/visits/${id}`), v.id);
    await expect(page.getByText('Your unsaved changes are back. Save or send them when you are ready.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Diagnosis' })).toHaveValue('Private draft');
  });

  test('save draft, reload keeps it, and typing clears Draft saved', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 604 });
    const page = await open(await doctor(), `/doctor/visits/${v.id}`);
    await page.getByLabel('Diagnosis').fill('Seasonal allergy');
    await page.getByLabel('Medicine 1', { exact: true }).fill('Tab. Cetirizine 10 mg');
    await page.getByLabel('Advice').fill('Avoid dust');
    await button(page, 'Save draft').click();
    await expect(page.getByText('Draft saved')).toBeVisible();
    await page.getByLabel('Advice').fill('Avoid dust and cold drinks');
    await expect(page.getByText('Draft saved')).toHaveCount(0);

    await button(page, 'Save draft').click();
    await expect(page.getByText('Draft saved')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Diagnosis')).toHaveValue('Seasonal allergy');
    await expect(page.getByLabel('Medicine 1', { exact: true })).toHaveValue('Tab. Cetirizine 10 mg');
    await expect(page.getByLabel('Advice')).toHaveValue('Avoid dust and cold drinks');
  });

  test('finish and send, Change clears Sent message, Discard changes resets medicines, notes and vitals', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 605, bloodPressure: '120/80' });
    const page = await open(await doctor(), `/doctor/visits/${v.id}`);
    await page.getByLabel('Medicine 1', { exact: true }).fill('Tab. Amoxicillin 500 mg');
    await page.getByLabel('Notes').fill('Original note');
    await button(page, 'Finish and send to reception').click();
    await expect(page.getByText('Sent to reception for printing')).toBeVisible();

    await button(page, 'Change').click();
    await expect(page.getByText('Sent to reception for printing')).toHaveCount(0);
    await expect(page.getByText('Reception will be asked to print it again')).toBeVisible();

    await page.getByLabel('Medicine 1', { exact: true }).fill('Tab. Wrong Med 10 mg');
    await page.getByLabel('Notes').fill('Changed note');
    await button(page, 'Edit').click();
    await page.getByLabel(/^BP/).fill('160/100');
    await button(page, 'Discard changes').click();

    await expect(page.getByLabel('Medicine 1', { exact: true })).toHaveValue('Tab. Amoxicillin 500 mg');
    await expect(page.getByLabel('Notes')).toHaveValue('Original note');
    await expect(page.getByText('120/80')).toBeVisible();
    await expect(page.getByText('160/100')).toHaveCount(0);
  });

  test('sending a new version asks reception to print again', async ({ open }) => {
    const p = await patient();
    const rx = await prescription(p, [{ name: 'Tab. Paracetamol 500 mg', frequency: '1-0-1', timing: 'After food', duration: '3 days', note: '' }]);
    await ok(await reception(), 'POST', `/api/prescriptions/${rx.id}/printed`, { copy: 'full' });
    await ok(await reception(), 'POST', `/api/prescriptions/${rx.id}/printed`, { copy: 'medicines' });

    const page = await open(await doctor(), `/doctor/visits/${rx.visit.id}`);
    await button(page, 'Change').click();
    await page.getByLabel('Advice').fill('Drink warm water');
    await button(page, 'Send new version').click();
    await expect(page.getByText('Sent to reception for printing')).toBeVisible();

    const rPage = await open(await reception(), '/reception');
    const card = rPage.locator('aside section').filter({ hasText: 'Ready to print' }).locator('li').filter({ hasText: p.name });
    await expect(card.getByText('Changed by the doctor, print again')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Prescription', exact: true })).toBeVisible();
  });

  test('doctor saves notes while reception changed vitals: reception vitals survive', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 606 });
    const page = await open(await doctor(), `/doctor/visits/${v.id}`);
    await expect(page.getByLabel('Notes')).toBeVisible();
    await ok(await reception(), 'PATCH', `/api/appointments/${v.id}`, { bloodPressure: '132/84', weight: '68' });
    await page.getByLabel('Notes').fill('Follow up next week');
    await button(page, 'Save draft').click();
    await expect(page.getByText('Draft saved')).toBeVisible();

    const saved = await getVisit(v.id);
    expect(saved.doctorNotes).toBe('Follow up next week');
    expect(saved.bloodPressure).toBe('132/84');
    expect(saved.weight).toBe('68');
  });

  test('Repeat medicines pressed twice adds each medicine once', async ({ open }) => {
    const p = await patient();
    await prescription(p, [
      { name: 'Tab. Amlodipine 5 mg', frequency: '1-0-0', timing: 'Morning', duration: '30 days', note: '' },
      { name: 'Tab. Metformin 500 mg', frequency: '1-0-1', timing: 'After food', duration: '30 days', note: '' },
    ], { scheduledAt: new Date(Date.now() - 86_400_000 * 3), status: 'COMPLETED' });
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 607 });
    const page = await open(await doctor(), `/doctor/visits/${v.id}`);
    await expect(page.getByText('Earlier visits')).toBeVisible();
    const repeat = button(page, 'Repeat medicines');
    await repeat.click();
    await repeat.click();
    await expect(page.getByRole('combobox', { name: /^Medicine \d+$/ })).toHaveCount(2);
    await expect(page.getByLabel('Medicine 1', { exact: true })).toHaveValue('Tab. Amlodipine 5 mg');
    await expect(page.getByLabel('Medicine 2', { exact: true })).toHaveValue('Tab. Metformin 500 mg');
  });

  test('fields are locked while saving, and double click on Send sends once', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 608 });
    const page = await open(await doctor(), `/doctor/visits/${v.id}`);
    await page.getByLabel('Medicine 1', { exact: true }).fill('Tab. Zinc 50 mg');
    let calls = 0;
    await page.route(`**/api/appointments/${v.id}/prescription`, async (r) => {
      calls++;
      await new Promise((f) => setTimeout(f, 500));
      return r.continue();
    });
    await button(page, 'Finish and send to reception').dblclick();
    await expect(page.getByLabel('Medicine 1', { exact: true })).toBeDisabled();
    await expect(page.getByText('Sent to reception for printing')).toBeVisible();
    expect(calls).toBe(1);
    expect(await db.prescription.count({ where: { appointmentId: v.id } })).toBe(1);
  });

  test('a cancelled or missed visit is read-only', async ({ open }) => {
    const p1 = await patient();
    const p2 = await patient();
    const cancelled = await visit(p1, { status: 'CANCELLED' });
    const missed = await visit(p2, { status: 'NO_SHOW' });
    for (const v of [cancelled, missed]) {
      const page = await open(await doctor(), `/doctor/visits/${v.id}`);
      await expect(page.getByText('This visit was cancelled or missed.')).toBeVisible();
      await expect(page.getByLabel('Diagnosis')).toBeDisabled();
      await expect(page.getByLabel('Notes')).toBeDisabled();
      await expect(button(page, 'Finish and send to reception')).toHaveCount(0);
    }
  });

  test('No prescription needed: dismiss keeps visit open, accept completes it', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 609 });
    const page = await open(await doctor(), `/doctor/visits/${v.id}`);
    const asked = answer(page, false);
    await button(page, 'No prescription needed').click();
    await expect.poll(() => asked.length).toBe(1);
    expect((await getVisit(v.id)).status).toBe('CHECKED_IN');

    answer(page, true);
    await button(page, 'No prescription needed').click();
    await expect(page).toHaveURL(/\/doctor\/dashboard/);
    expect((await getVisit(v.id)).status).toBe('COMPLETED');
  });

  test('going from one visit to the next never shows the previous patient’s data', async ({ open }) => {
    const p1 = await patient();
    const p2 = await patient();
    const v1 = await visit(p1, { status: 'CHECKED_IN', tokenNumber: 610, chiefComplaint: 'Complaint Alpha' });
    const v2 = await visit(p2, { status: 'CHECKED_IN', tokenNumber: 611, chiefComplaint: 'Complaint Beta' });
    const page = await open(await doctor(), `/doctor/visits/${v1.id}`);
    await page.getByLabel('Medicine 1', { exact: true }).fill('Tab. AlphaMed 10 mg');
    await button(page, 'Finish and send to reception').click();
    await expect(page.getByText('Sent to reception for printing')).toBeVisible();
    await page.route(`**/api/appointments/${v2.id}`, async (r) => {
      await new Promise((f) => setTimeout(f, 400));
      return r.continue();
    });
    await page.getByRole('link', { name: 'Today', exact: true }).click();
    await expect(page).toHaveURL(/\/doctor\/dashboard/);
    await page.locator(`a[href="/doctor/visits/${v2.id}"]:visible`).click();
    await expect(page.getByRole('heading', { level: 1, name: p1.name })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: p2.name })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Complaints' })).toHaveValue('Complaint Beta');
    await expect(page.getByRole('combobox', { name: 'Medicine 1', exact: true })).toHaveValue('');
  });
});

test.describe('patients, earnings, staff and profile', () => {
  test('patients search: slow older answer never replaces newer one, and error clears old results', async ({ open }) => {
    const p = await patient();
    await visit(p);
    const page = await open(await doctor(), '/doctor/patients');
    await expect(page.getByText('Finding patients…')).toHaveCount(0);

    await page.route('**/api/patients?q=slowterm*', async (r) => {
      await new Promise((f) => setTimeout(f, 1000));
      return r.fulfill({ json: { patients: [{ id: 'stale', name: 'Stale Patient', phoneNumber: '+919999999999', visits: 1, lastVisit: null, family: [] }] } }).catch(() => {});
    });
    const search = page.getByPlaceholder('Mobile number or name');
    await search.fill('slowterm');
    await page.waitForTimeout(300);
    await search.fill(p.name);
    await expect(page.getByRole('link', { name: p.name })).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page.getByRole('link', { name: p.name })).toBeVisible();
    await expect(page.getByText('Stale Patient')).toHaveCount(0);

    await page.route('**/api/patients?q=boom*', (r) => r.fulfill({ status: 500, json: { error: 'Search failed' } }));
    await search.fill('boom');
    await expect(page.getByText('Search failed')).toBeVisible();
    await expect(page.getByRole('link', { name: p.name })).toHaveCount(0);
  });

  test('earnings: changing month never shows another month’s figures, also after an error or slow answer', async ({ open }) => {
    const page = await open(await doctor(), '/doctor/earnings');
    await expect(page.getByText('Fees collected', { exact: true })).toBeVisible();

    // Slow answer for an older month arriving after a newer month is chosen
    let callCount = 0;
    await page.route('**/api/doctor/earnings?month=*', async (r) => {
      callCount++;
      const url = new URL(r.request().url());
      const m = url.searchParams.get('month')!;
      if (callCount === 1) {
        await new Promise((f) => setTimeout(f, 1000));
        return r.fulfill({ json: { month: m, running: false, total: 99999, previous: 0, visits: 99, unpaid: 0, today: 0, byDay: {}, byMethod: {}, byType: {} } }).catch(() => {});
      }
      return r.fulfill({ json: { month: m, running: false, total: 1234, previous: 0, visits: 2, unpaid: 0, today: 0, byDay: {}, byMethod: {}, byType: {} } });
    });
    await button(page, 'Previous month').click();
    await button(page, 'Previous month').click();
    await expect(page.getByText('₹1,234')).toBeVisible();
    await page.waitForTimeout(1200);
    await expect(page.getByText('₹1,234')).toBeVisible();
    await expect(page.getByText('₹99,999')).toHaveCount(0);

    await page.unroute('**/api/doctor/earnings?month=*');
    await page.route('**/api/doctor/earnings?month=*', (r) => r.fulfill({ status: 500, json: { error: 'Could not load earnings' } }));
    await button(page, 'Previous month').click();
    await expect(page.getByText('Could not load earnings')).toBeVisible();
    await expect(page.getByText('Fees collected')).toHaveCount(0);
  });

  test('staff: add, duplicate/wrong number keeps the form, remove with dismiss and accept', async ({ open }) => {
    const page = await open(await doctor(), '/doctor/staff');
    const name = await newName();
    const phone = await newPhone();

    // Wrong number keeps form
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Mobile number').fill('123');
    await button(page, 'Add').click();
    await expect(page.getByRole('status')).toHaveClass(/text-bad/);
    await expect(page.getByLabel('Name')).toHaveValue(name);
    await expect(page.getByLabel('Mobile number')).toHaveValue('123');

    // Valid add
    await page.getByLabel('Mobile number').fill(phone);
    await button(page, 'Add').click();
    const item = page.locator('li').filter({ hasText: name });
    await expect(item).toBeVisible();

    // Duplicate keeps form
    await page.getByLabel('Name').fill('Dup Staff');
    await page.getByLabel('Mobile number').fill(phone);
    await button(page, 'Add').click();
    await expect(page.getByRole('status')).toHaveClass(/text-bad/);
    await expect(page.getByLabel('Name')).toHaveValue('Dup Staff');

    // Remove dismiss then accept
    const asked = answer(page, false);
    await item.getByRole('button', { name: 'Remove' }).click();
    await expect.poll(() => asked.length).toBe(1);
    await expect(item).toBeVisible();

    answer(page, true);
    await item.getByRole('button', { name: 'Remove' }).click();
    await expect(item).toHaveCount(0);
  });

  test('public profile entries: add, edit, delete, unsaved close warning, and partial photo failure', async ({ open }) => {
    const page = await open(await doctor(), '/doctor/profile');
    await expect(page.getByRole('heading', { name: 'What patients see' })).toBeVisible();

    const title = `Fellowship ${await newName()}`;
    await button(page, 'Add a certificate').click();
    await dialog(page).getByLabel('Name of the certificate').fill(title);
    const askNo = answer(page, false);
    await dialog(page).getByRole('button', { name: 'Close' }).first().click();
    await expect.poll(() => askNo.length).toBe(1);
    await expect(dialog(page).getByLabel('Name of the certificate')).toHaveValue(title);

    await dialog(page).getByLabel('Issued by').fill('National Board');
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(dialog(page)).toHaveCount(0);
    const entry = page.locator('li').filter({ hasText: title });
    await expect(entry).toBeVisible();

    // Edit
    await entry.getByRole('button', { name: `Edit ${title}` }).click();
    await dialog(page).getByLabel('Year').fill('2024');
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(entry.getByText(/2024/)).toBeVisible();

    // Delete
    answer(page, true);
    await entry.getByRole('button', { name: `Delete ${title}` }).click();
    await expect(entry).toHaveCount(0);

    // Clinic photos: if one of two fails, the uploaded one still shows
    const clinicSection = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Clinic photos' }) });
    const before = await clinicSection.locator('li').count();
    let count = 0;
    await page.route('**/api/doctor/images', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      count++;
      if (count === 2) return r.fulfill({ status: 500, json: { error: 'Second photo failed' } });
      return r.continue();
    });
    await clinicSection.locator('input[type="file"]').setInputFiles([
      { name: 'one.png', mimeType: 'image/png', buffer: PNG },
      { name: 'two.png', mimeType: 'image/png', buffer: PNG },
    ]);
    await expect(page.getByText('Second photo failed')).toBeVisible();
    await expect(clinicSection.locator('li')).toHaveCount(before + 1);

    // Clean up uploaded photo
    answer(page, true);
    await clinicSection.getByRole('button', { name: 'Remove this photo' }).last().click();
    await expect(clinicSection.locator('li')).toHaveCount(before);
  });
});
