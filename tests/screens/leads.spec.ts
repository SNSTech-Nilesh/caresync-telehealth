import { answer, button, day, db, dialog, expect, hold, newName, patient, reception, slot, test, time } from './lib';

async function expiredLead(p = undefined as Awaited<ReturnType<typeof patient>> | undefined, over: Record<string, unknown> = {}) {
  const who = p ?? (await patient());
  const h = await hold(who, over);
  await db.bookingRequest.update({ where: { id: h.id }, data: { heldUntil: new Date(Date.now() - 60_000) } });
  return { who, hold: h };
}

test.describe('leads', () => {
  test('an expired unpaid hold appears as a lead', async ({ open }) => {
    const { who } = await expiredLead();
    const page = await open(await reception(), '/reception/leads');
    const row = page.locator('tbody tr').filter({ hasText: who.name });
    await expect(row).toBeVisible();
    await expect(row.getByText('Did not pay')).toBeVisible();
  });

  test('note the call: call later, not interested, note persists when reopened, and tabs show the right people', async ({ open }) => {
    const { who } = await expiredLead();
    const page = await open(await reception(), '/reception/leads');
    const row = page.locator('tbody tr').filter({ hasText: who.name });
    await row.getByRole('button', { name: 'Note the call' }).click();
    await dialog(page).getByLabel('Note').fill('Asked to call after 6 pm');
    await dialog(page).getByRole('button', { name: 'Call later' }).click();
    await expect(page.getByRole('status').filter({ hasText: `${who.name} is marked to call later` })).toBeVisible();
    await expect(row.getByText('Call later')).toBeVisible();
    await expect(row.getByText('Asked to call after 6 pm')).toBeVisible();

    // Reopening keeps the note
    await row.getByRole('button', { name: 'Note the call' }).click();
    await expect(dialog(page).getByLabel('Note')).toHaveValue('Asked to call after 6 pm');
    await dialog(page).getByLabel('Note').fill('Found another clinic');
    await dialog(page).getByRole('button', { name: 'Not interested' }).click();
    await expect(row).toHaveCount(0);

    // Switching tabs shows the right people
    await button(page, 'Not interested').click();
    const closedRow = page.locator('tbody tr').filter({ hasText: who.name });
    await expect(closedRow).toBeVisible();
    await expect(closedRow.getByText('Found another clinic')).toBeVisible();
    await button(page, 'To follow up').click();
    await expect(page.locator('tbody tr').filter({ hasText: who.name })).toHaveCount(0);
  });

  test('book at the desk, send a payment link, and a taken time is refused and cleared', async ({ open }) => {
    const first = await expiredLead();
    const second = await expiredLead();
    const third = await expiredLead();
    const page = await open(await reception(), '/reception/leads');

    // Book at the desk
    await page.locator('tbody tr').filter({ hasText: first.who.name }).getByRole('button', { name: 'Book' }).click();
    await dialog(page).getByRole('button', { name: 'Book, pay at the desk' }).click();
    await expect(page.getByRole('status').filter({ hasText: `${first.who.name} is booked` })).toBeVisible();
    expect(await db.appointment.count({ where: { patientId: first.who.id } })).toBe(1);

    // Send a payment link
    await page.locator('tbody tr').filter({ hasText: second.who.name }).getByRole('button', { name: 'Book' }).click();
    await dialog(page).getByRole('button', { name: /^Send link for / }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Payment link sent' })).toBeVisible();
    await expect(page.locator('tbody tr').filter({ hasText: second.who.name }).getByText(/Link sent/)).toBeVisible();

    // Time taken meanwhile is refused and cleared
    await page.locator('tbody tr').filter({ hasText: third.who.name }).getByRole('button', { name: 'Book' }).click();
    await hold(await patient(), { scheduledAt: third.hold.scheduledAt });
    await dialog(page).getByRole('button', { name: 'Book, pay at the desk' }).click();
    await expect(dialog(page).getByRole('alert')).toBeVisible();
    await expect(dialog(page).getByRole('button', { name: 'Send payment link', exact: true })).toBeDisabled();
  });

  test('changing visit type clears the time and the error', async ({ open }) => {
    const { who, hold: h } = await expiredLead();
    const page = await open(await reception(), '/reception/leads');
    await page.locator('tbody tr').filter({ hasText: who.name }).getByRole('button', { name: 'Book' }).click();
    await hold(await patient(), { scheduledAt: h.scheduledAt });
    await dialog(page).getByRole('button', { name: 'Book, pay at the desk' }).click();
    await expect(dialog(page).getByRole('alert')).toBeVisible();

    await dialog(page).getByRole('button', { name: 'Video call' }).click();
    await expect(dialog(page).getByRole('alert')).toHaveCount(0);
    await expect(dialog(page).getByRole('button', { name: 'Send payment link', exact: true })).toBeDisabled();

    const other = await slot();
    await day(page, other).click();
    await time(page, other).click();
    await expect(dialog(page).getByRole('button', { name: /^Send link for / })).toBeEnabled();
  });

  test('special characters in call notes are shown safely as plain text', async ({ open }) => {
    const who = await patient(await newName());
    await expiredLead(who);
    const page = await open(await reception(), '/reception/leads');
    const row = page.locator('tbody tr').filter({ hasText: who.name });
    await row.getByRole('button', { name: 'Note the call' }).click();
    const note = 'हिंदी नोट 😊 <script>window.__xss=1</script>';
    await dialog(page).getByLabel('Note').fill(note);
    await dialog(page).getByRole('button', { name: 'Call later' }).click();
    await expect(row.getByText('हिंदी नोट 😊')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  test('Escape with a typed note asks first, and the lead count badge updates after noting a call', async ({ open }) => {
    const { who } = await expiredLead();
    const page = await open(await reception(), '/reception/leads');
    const navLeads = page.getByRole('link', { name: /^Leads/ });
    await expect(navLeads).toContainText(/\d+/); // let the initial count load finish before stubbing
    let countReply = 7;
    let countCalls = 0;
    await page.route('**/api/leads/count', (r) => {
      countCalls++;
      return r.fulfill({ json: { count: countReply } });
    });
    await page.evaluate(() => window.dispatchEvent(new Event('caresync_leads_changed')));
    await expect(navLeads).toContainText('7');
    const callsBefore = countCalls;

    const row = page.locator('tbody tr').filter({ hasText: who.name });
    await row.getByRole('button', { name: 'Note the call' }).click();
    await dialog(page).getByLabel('Note').fill('Draft call note');
    const askNo = answer(page, false);
    await page.keyboard.press('Escape');
    await expect.poll(() => askNo.length).toBe(1);
    await expect(dialog(page).getByLabel('Note')).toHaveValue('Draft call note');

    countReply = 6;
    await dialog(page).getByRole('button', { name: 'Not interested' }).click();
    await expect(row).toHaveCount(0);
    await expect.poll(() => countCalls).toBeGreaterThan(callsBefore);
    await expect(navLeads).toContainText('6');
  });

  test('failed refunds are listed on the leads screen', async ({ open }) => {
    const who = await patient();
    const docId = (await db.doctorProfile.findFirstOrThrow()).id;
    const req = await db.bookingRequest.create({
      data: {
        patientId: who.id,
        doctorId: docId,
        patientName: who.name,
        appointmentType: 'ONLINE',
        scheduledAt: new Date(Date.now() + 86_400_000),
        amount: 50_000,
        heldUntil: new Date(Date.now() - 60_000),
        status: 'BOOKED',
      },
    });
    const pay = await db.payment.create({
      data: {
        requestId: req.id,
        kind: 'CHECKOUT',
        gatewayId: `order_rf_${Date.now()}`,
        paymentId: `pay_rf_${Date.now()}`,
        amount: 50_000,
        status: 'REFUND_FAILED',
        refundError: 'Not enough balance in Razorpay',
        refundReason: 'Cancelled early',
      },
    });
    const page = await open(await reception(), '/reception/leads');
    await expect(page.getByRole('heading', { name: 'Refunds that did not go through' })).toBeVisible();
    await expect(page.getByText('Not enough balance in Razorpay')).toBeVisible();
    await expect(page.getByText(who.name).first()).toBeVisible();
    await db.payment.delete({ where: { id: pay.id } });
    await db.bookingRequest.delete({ where: { id: req.id } });
  });
});
