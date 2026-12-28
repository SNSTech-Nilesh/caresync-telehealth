import { addDays, clinicDate, formatDate, formatTime } from '@/lib/clinic-time';
import { MEDICINE, answer, button, day, db, dialog, doctor, expect, getVisit, hold, newName, newPhone, ok, patient, prescription, reception, slot, test, time, visit } from './lib';

const rowOf = (page: import('@playwright/test').Page, name: string) => page.locator('tbody tr').filter({ hasText: name });
const roundMinute = (d = new Date()) => new Date(Math.floor(d.getTime() / 60_000) * 60_000);
const walkInTime = () => {
  const d = new Date();
  d.setSeconds(17, 250);
  return d;
};

test.describe('desk list and checks', () => {
  test('check in shows a token, and double click gives one token', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { scheduledAt: roundMinute() });
    const page = await open(await reception(), '/reception');
    const row = rowOf(page, p.name);
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Check in', exact: true }).dblclick();
    await expect(page.getByRole('status').filter({ hasText: `${p.name} has token` })).toBeVisible();
    const saved = await getVisit(v.id);
    expect(saved.status).toBe('CHECKED_IN');
    expect(saved.tokenNumber).toBeTruthy();
    await expect(row.getByLabel(`Token ${saved.tokenNumber}`)).toBeVisible();
    await expect(row.getByRole('button', { name: 'Check in', exact: true })).toHaveCount(0);
  });

  test('changing day clears the search, the message and the old rows; Back to today works from search', async ({ open }) => {
    const p = await patient();
    await visit(p, { scheduledAt: roundMinute() });
    const page = await open(await reception(), '/reception');
    await expect(rowOf(page, p.name)).toBeVisible();
    await rowOf(page, p.name).getByRole('button', { name: 'Check in', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${p.name} has token` })).toBeVisible();

    const search = page.getByPlaceholder('Name, mobile or booking code');
    await search.fill(p.name);
    await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible();
    await button(page, 'Back to today').click();
    await expect(search).toHaveValue('');
    await expect(page.getByRole('heading', { name: formatDate(clinicDate(), { weekday: 'long', day: 'numeric', month: 'long' }) })).toBeVisible();

    await search.fill(p.name);
    await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible();
    await button(page, 'Next day').click();
    await expect(search).toHaveValue('');
    await expect(page.getByRole('status').filter({ hasText: `${p.name} has token` })).toHaveCount(0);
    await expect(rowOf(page, p.name)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: formatDate(addDays(clinicDate(), 1), { weekday: 'long', day: 'numeric', month: 'long' }) })).toBeVisible();
  });

  test('a slow answer for an old day or search never appears under the new one', async ({ open }) => {
    const oldP = await patient();
    const newP = await patient();
    const page = await open(await reception(), '/reception');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const tomorrow = addDays(clinicDate(), 1);
    const dayAfter = addDays(clinicDate(), 2);
    await page.route(`**/api/appointments?date=${tomorrow}`, async (r) => {
      await new Promise((f) => setTimeout(f, 1200));
      return r.fulfill({ json: { appointments: [{ id: 'old-day', bookedForName: oldP.name, patient: { id: 'p1', name: oldP.name, phoneNumber: oldP.phoneNumber }, appointmentType: 'OFFLINE', scheduledAt: `${tomorrow}T09:00:00.000Z`, durationMinutes: 5, status: 'SCHEDULED' }] } }).catch(() => {});
    });
    await page.route(`**/api/appointments?date=${dayAfter}`, (r) =>
      r.fulfill({ json: { appointments: [{ id: 'new-day', bookedForName: newP.name, patient: { id: 'p2', name: newP.name, phoneNumber: newP.phoneNumber }, appointmentType: 'OFFLINE', scheduledAt: `${dayAfter}T09:00:00.000Z`, durationMinutes: 5, status: 'SCHEDULED' }] } })
    );
    await button(page, 'Next day').click();
    await button(page, 'Next day').click();
    await expect(rowOf(page, newP.name)).toBeVisible();
    await page.waitForTimeout(1400);
    await expect(rowOf(page, newP.name)).toBeVisible();
    await expect(rowOf(page, oldP.name)).toHaveCount(0);

    // Same for search: slow older search must not overwrite newer day
    await page.unroute(`**/api/appointments?date=${tomorrow}`);
    await page.route('**/api/appointments?q=*', async (r) => {
      await new Promise((f) => setTimeout(f, 1000));
      return r.fulfill({ json: { appointments: [{ id: 'old-q', bookedForName: oldP.name, patient: { id: 'p1', name: oldP.name, phoneNumber: oldP.phoneNumber }, appointmentType: 'OFFLINE', scheduledAt: `${dayAfter}T10:00:00.000Z`, durationMinutes: 5, status: 'SCHEDULED' }] } }).catch(() => {});
    });
    await page.getByPlaceholder('Name, mobile or booking code').fill('slowquery');
    await page.waitForTimeout(350);
    await button(page, 'Back to today').click();
    await page.waitForTimeout(1200);
    await expect(rowOf(page, oldP.name)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: formatDate(clinicDate(), { weekday: 'long', day: 'numeric', month: 'long' }) })).toBeVisible();
  });

  test('starting a slow action and changing day before it finishes shows the new day, not an endless loader', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { scheduledAt: roundMinute() });
    const page = await open(await reception(), '/reception');
    const row = rowOf(page, p.name);
    await expect(row).toBeVisible();

    await page.route('**/api/appointments/check-in', async (r) => {
      await new Promise((f) => setTimeout(f, 1200));
      return r.continue().catch(() => {});
    });
    await row.getByRole('button', { name: 'Check in', exact: true }).click();
    await button(page, 'Next day').click();
    await expect(page.getByRole('heading', { name: formatDate(addDays(clinicDate(), 1), { weekday: 'long', day: 'numeric', month: 'long' }) })).toBeVisible();
    await expect(page.getByText('Getting the visits ready…')).toHaveCount(0);
    await page.waitForTimeout(1400);
    await expect(rowOf(page, p.name)).toHaveCount(0);
    await expect(page.getByText('Getting the visits ready…')).toHaveCount(0);

    // Check DB that check-in succeeded, then go back to today and see the token
    const saved = await getVisit(v.id);
    expect(saved.status).toBe('CHECKED_IN');
    expect(saved.tokenNumber).toBeTruthy();
    await button(page, 'Back to today').click();
    await expect(rowOf(page, p.name).getByLabel(`Token ${saved.tokenNumber}`)).toBeVisible();
  });

  test('cancel visit: dismissing changes nothing; accepting cancels and removes buttons', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { scheduledAt: roundMinute() });
    const page = await open(await reception(), '/reception');
    const row = rowOf(page, p.name);
    await expect(row).toBeVisible();

    const asked = answer(page, false);
    await row.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect.poll(() => asked.length).toBe(1);
    expect((await getVisit(v.id)).status).toBe('SCHEDULED');
    await expect(row.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();

    answer(page, true);
    await row.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(row.getByText('Cancelled')).toBeVisible();
    await expect(row.getByRole('button', { name: 'Check in', exact: true })).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'No-show', exact: true })).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'Vitals', exact: true })).toHaveCount(0);
    expect((await getVisit(v.id)).status).toBe('CANCELLED');
  });

  test('no-show on a booked time offers that time to someone else; no-show on a walk-in does not', async ({ open }) => {
    const booked = await patient();
    const walkIn = await patient();
    const nextP = await patient();
    // Pick a free 5-minute slot on today's schedule (works at any hour, including after 23:20 IST)
    const { slots } = await ok(await reception(), 'GET', `/api/appointments?slots=true&date=${clinicDate()}&type=OFFLINE`);
    const available = (slots as { isoString: string; available: boolean }[]).filter((s) => s.available);
    const future = available.filter((s) => +new Date(s.isoString) > Date.now() + 30 * 60_000);
    const free = (future.length ? future : available).at(-1)!;
    const bookedAt = new Date(free.isoString);
    const vBooked = await visit(booked, { scheduledAt: bookedAt });
    await visit(walkIn, { scheduledAt: walkInTime() });
    const page = await open(await reception(), '/reception');

    await rowOf(page, booked.name).getByRole('button', { name: 'No-show', exact: true }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole('heading', { name: `Give the ${formatTime(bookedAt)} slot to someone else` })).toBeVisible();

    // Give the freed time to another patient and verify in DB
    await dialog(page).getByLabel('Mobile number').fill(nextP.phoneNumber);
    await dialog(page).getByLabel('Patient’s name').fill(nextP.name);
    await dialog(page).getByRole('button', { name: /^Book / }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect((await getVisit(vBooked.id)).status).toBe('NO_SHOW');
    const replacement = await db.appointment.findFirstOrThrow({ where: { patientId: nextP.id } });
    expect(replacement.scheduledAt.toISOString()).toBe(bookedAt.toISOString());

    await rowOf(page, walkIn.name).getByRole('button', { name: 'No-show', exact: true }).click();
    await expect(rowOf(page, walkIn.name).getByText('Did not come')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(dialog(page)).toHaveCount(0);
  });

  test('Arrived late works on a missed visit today', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'NO_SHOW', scheduledAt: roundMinute() });
    const page = await open(await reception(), '/reception');
    const row = rowOf(page, p.name);
    await expect(row.getByText('Did not come')).toBeVisible();
    await row.getByRole('button', { name: 'Arrived late', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${p.name} has token` })).toBeVisible();
    const saved = await getVisit(v.id);
    expect(saved.status).toBe('CHECKED_IN');
    expect(saved.tokenNumber).toBeTruthy();
  });

  test('a visit on another day has no Check in or No-show button', async ({ open }) => {
    const p = await patient();
    const at = await slot();
    await visit(p, { scheduledAt: new Date(at) });
    const page = await open(await reception(), '/reception');
    await page.getByPlaceholder('Name, mobile or booking code').fill(p.name);
    const row = rowOf(page, p.name);
    await expect(row).toBeVisible();
    await expect(row.getByRole('button', { name: 'Check in', exact: true })).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'No-show', exact: true })).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  });

  test('printing changes the button to Printed', async ({ open }) => {
    const p = await patient();
    const rx = await prescription(p, [MEDICINE]);
    const page = await open(await reception(), '/reception');
    const readyCard = page.locator('aside section').filter({ hasText: 'Ready to print' }).locator('li').filter({ hasText: p.name });
    await expect(readyCard).toBeVisible();
    await page.route(`**/api/prescriptions/${rx.id}/pdf**`, (r) => r.fulfill({ contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\n%%EOF') }));
    await readyCard.getByRole('button', { name: 'Prescription', exact: true }).click();
    await expect(readyCard.getByRole('button', { name: 'Printed', exact: true })).toBeVisible();
    const saved = await db.prescription.findUniqueOrThrow({ where: { id: rx.id } });
    expect(saved.printedAt).toBeTruthy();
    expect(saved.medicinesPrintedAt).toBeNull();
  });
});

test.describe('fee and vitals dialogs', () => {
  test('fee stays empty and pay buttons disabled until doctor profile loads, then saves Cash, UPI, and Mark as not paid', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { scheduledAt: roundMinute() });
    const page = await open(await reception(), '/reception');
    let releaseProfile!: () => void;
    const waitProfile = new Promise<void>((r) => (releaseProfile = r));
    await page.route('**/api/doctor/profile', async (r) => {
      await waitProfile;
      return r.continue();
    });
    await page.reload();
    const row = rowOf(page, p.name);
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Collect', exact: true }).click();
    const d = dialog(page);
    await expect(d.getByLabel('Amount in rupees')).toHaveValue('');
    await expect(d.getByRole('button', { name: 'Cash' })).toBeDisabled();
    await expect(d.getByRole('button', { name: 'UPI' })).toBeDisabled();
    await expect(d.getByRole('button', { name: 'Card' })).toBeDisabled();

    releaseProfile();
    await expect(d.getByLabel('Amount in rupees')).toHaveValue('500');
    await expect(d.getByRole('button', { name: 'Cash' })).toBeEnabled();
    await d.getByRole('button', { name: 'Cash' }).click();
    await expect(row.getByRole('button', { name: /₹500 Cash/ })).toBeVisible();

    // Closing without saving keeps the old amount
    await row.getByRole('button', { name: /₹500 Cash/ }).click();
    await d.getByLabel('Amount in rupees').fill('999');
    await d.getByRole('button', { name: 'Close' }).first().click();
    await expect(dialog(page)).toHaveCount(0);
    expect((await getVisit(v.id)).feeAmount).toBe(500);

    // Change to UPI with another amount
    await row.getByRole('button', { name: /₹500 Cash/ }).click();
    await d.getByLabel('Amount in rupees').fill('750');
    await d.getByRole('button', { name: 'UPI' }).click();
    await expect(row.getByRole('button', { name: /₹750 UPI/ })).toBeVisible();
    expect((await getVisit(v.id)).paymentMethod).toBe('UPI');

    // Mark as not paid
    await row.getByRole('button', { name: /₹750 UPI/ }).click();
    await d.getByRole('button', { name: 'Mark as not paid' }).click();
    await expect(row.getByRole('button', { name: 'Collect', exact: true })).toBeVisible();
    const cleared = await getVisit(v.id);
    expect(cleared.paidAt).toBeNull();
  });

  test('vitals: doctor changes BP while reception has dialog open; saving only weight keeps both', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { scheduledAt: roundMinute() });
    const page = await open(await reception(), '/reception');
    const row = rowOf(page, p.name);
    await row.getByRole('button', { name: 'Vitals', exact: true }).click();
    await ok(await doctor(), 'PATCH', `/api/appointments/${v.id}`, { bloodPressure: '140/90' });
    await dialog(page).getByLabel(/Weight/).fill('72');
    await dialog(page).getByRole('button', { name: 'Save vitals' }).click();
    await expect(dialog(page)).toHaveCount(0);
    const saved = await getVisit(v.id);
    expect(saved.bloodPressure).toBe('140/90');
    expect(saved.weight).toBe('72');
  });

  test('unsaved dialog asks on Escape, cross, outside click, and double Escape; untouched closes cleanly', async ({ open }) => {
    const p = await patient();
    await visit(p, { scheduledAt: roundMinute() });
    const page = await open(await reception(), '/reception');
    const row = rowOf(page, p.name);

    // Untouched dialog closes without asking
    const untouchedAsked = answer(page, false);
    await row.getByRole('button', { name: 'Vitals', exact: true }).click();
    await dialog(page).getByRole('button', { name: 'Close' }).first().click();
    await expect(dialog(page)).toHaveCount(0);
    expect(untouchedAsked).toHaveLength(0);

    // Typed text triggers confirm on cross, outside click, Escape, and double Escape
    await row.getByRole('button', { name: 'Vitals', exact: true }).click();
    await dialog(page).getByLabel(/Weight/).fill('65');

    const askNo = answer(page, false);
    await dialog(page).getByRole('button', { name: 'Close' }).first().click();
    await expect.poll(() => askNo.length).toBe(1);
    expect(askNo[0]).toContain('Close without saving?');
    await expect(dialog(page).getByLabel(/Weight/)).toHaveValue('65');

    await page.mouse.click(5, 5);
    await expect.poll(() => askNo.length).toBe(2);
    await expect(dialog(page).getByLabel(/Weight/)).toHaveValue('65');

    await page.keyboard.press('Escape');
    await expect.poll(() => askNo.length).toBe(3);
    await expect(dialog(page).getByLabel(/Weight/)).toHaveValue('65');

    // Double Escape quickly must still ask and keep the dialog open when dismissed
    const beforeDouble = askNo.length;
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect.poll(() => askNo.length).toBeGreaterThan(beforeDouble);
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByLabel(/Weight/)).toHaveValue('65');

    // Accepting closes and reopening is empty
    answer(page, true);
    await dialog(page).getByRole('button', { name: 'Close' }).first().click();
    await expect(dialog(page)).toHaveCount(0);
    await row.getByRole('button', { name: 'Vitals', exact: true }).click();
    await expect(dialog(page).getByLabel(/Weight/)).toHaveValue('');
    await dialog(page).getByRole('button', { name: 'Close' }).first().click();

    // Add a patient dialog: bottom "Close" button also asks when typed, and closes cleanly when untouched
    await button(page, 'Add a patient').click();
    await dialog(page).getByLabel('Patient’s name').fill('Unsaved Name');
    const askAdd = answer(page, false);
    await dialog(page).getByRole('button', { name: 'Close' }).last().click();
    await expect.poll(() => askAdd.length).toBe(1);
    await expect(dialog(page).getByLabel('Patient’s name')).toHaveValue('Unsaved Name');
    answer(page, true);
    await dialog(page).getByRole('button', { name: 'Close' }).last().click();
    await expect(dialog(page)).toHaveCount(0);
  });
});

test.describe('add a patient dialog', () => {
  test('adds a walk-in, a booked time, and a family member', async ({ open }) => {
    const page = await open(await reception(), '/reception');

    // Walk-in
    const wPhone = await newPhone();
    const wName = await newName();
    await button(page, 'Add a patient').click();
    await dialog(page).getByLabel('Mobile number').fill(wPhone);
    await dialog(page).getByLabel('Patient’s name').fill(wName);
    await dialog(page).getByRole('button', { name: 'Give token' }).click();
    await expect(page.getByRole('status').filter({ hasText: `${wName} has token` })).toBeVisible();

    // Booked time with family member
    const fPhone = await newPhone();
    const holder = await newName();
    const child = await newName();
    const at = await slot();
    await button(page, 'Add a patient').click();
    await dialog(page).getByRole('button', { name: 'Clinic visit' }).click();
    await dialog(page).getByLabel('Mobile number').fill(fPhone);
    await dialog(page).getByLabel('Patient’s name').fill(holder);
    await dialog(page).getByLabel('This visit is for a family member on the same number').check();
    await dialog(page).locator('label:has-text("Patient’s name") input').fill(child);
    await dialog(page).getByLabel('Relation').selectOption('Child');
    await day(page, at).click();
    await time(page, at).click();
    await dialog(page).getByRole('button', { name: /^Book / }).click();
    await expect(page.getByRole('status').filter({ hasText: `${child} is booked` })).toBeVisible();
    const saved = await db.appointment.findFirstOrThrow({ where: { bookedForName: child } });
    expect(saved.relation).toBe('Child');
    expect(saved.scheduledAt.toISOString()).toBe(at);
  });

  test('switching type clears the time but keeps typed details; a taken time shows error, clears time, keeps form', async ({ open }) => {
    const page = await open(await reception(), '/reception');
    const phone = await newPhone();
    const name = await newName();
    const at = await slot();

    await button(page, 'Add a patient').click();
    await dialog(page).getByRole('button', { name: 'Clinic visit' }).click();
    await dialog(page).getByLabel('Mobile number').fill(phone);
    await dialog(page).getByLabel('Patient’s name').fill(name);
    await dialog(page).getByLabel('Reason for the visit').fill('Migraine');
    await day(page, at).click();
    await time(page, at).click();
    await expect(dialog(page).getByRole('button', { name: /^Book \d/ })).toBeVisible();

    await dialog(page).getByRole('button', { name: 'Video call' }).click();
    await expect(dialog(page).getByRole('button', { name: 'Book', exact: true })).toBeVisible();
    await expect(dialog(page).getByLabel('Mobile number')).toHaveValue(phone);
    await expect(dialog(page).getByLabel('Patient’s name')).toHaveValue(name);
    await expect(dialog(page).getByLabel('Reason for the visit')).toHaveValue('Migraine');

    // Time taken by someone else before saving
    const otherAt = await slot();
    await dialog(page).getByRole('button', { name: 'Clinic visit' }).click();
    await day(page, otherAt).click();
    await time(page, otherAt).click();
    await hold(await patient(), { scheduledAt: otherAt });
    await dialog(page).getByRole('button', { name: /^Book \d/ }).click();
    await expect(dialog(page).getByRole('alert')).toBeVisible();
    await expect(dialog(page).getByRole('button', { name: 'Book', exact: true })).toBeVisible();
    await expect(dialog(page).getByLabel('Patient’s name')).toHaveValue(name);
    await expect(dialog(page).getByLabel('Reason for the visit')).toHaveValue('Migraine');
  });

  test('edge cases: very long name, emoji, Hindi text, HTML escaping, and 500 error', async ({ open }) => {
    const p = await patient('रवि शर्मा 😊 <b>NotBold</b> ' + 'A'.repeat(60));
    const v = await visit(p, { scheduledAt: roundMinute(), chiefComplaint: '<img src=x onerror="window.__xss=1">' });
    const page = await open(await reception(), '/reception');
    const row = rowOf(page, 'रवि शर्मा');
    await expect(row).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    await expect(row.locator('b')).toHaveCount(0);

    await page.route(`**/api/appointments/${v.id}`, (r) => r.fulfill({ status: 500, json: { error: 'Server failed' } }));
    await row.getByRole('button', { name: 'No-show', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Server failed' })).toBeVisible();
  });
});
