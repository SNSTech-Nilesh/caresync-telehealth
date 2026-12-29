import { formatDate, formatTime } from '@/lib/clinic-time';
import { answer, button, closePayWindow, day, db, dialog, expect, hold, newName, newPhone, ok, patient, pay, payWindow, pick, ready, reception, signIn, slot, test, time, visit } from './lib';

const reason = 'Reason for the visit';
const heading = (page: import('@playwright/test').Page, name: string) => page.getByRole('heading', { name, exact: true });
const visitsOf = (patientId: string) => db.appointment.findMany({ where: { patientId } });

test.describe('choosing a time', () => {
  test('nothing can be booked until a time is chosen', async ({ open }) => {
    const page = await open(await patient());
    await ready(page);
    await expect(button(page, 'Book now')).toBeDisabled();
    await expect(button(page, 'Pay at clinic')).toBeDisabled();
  });

  test('another day clears the time, and what was typed stays', async ({ open }) => {
    const page = await open(await patient());
    const at = await slot();
    await pick(page, at);
    await page.getByLabel(reason).fill('Fever');
    await page.getByRole('group', { name: 'Day' }).getByRole('button').nth(1).click();
    await expect(button(page, 'Book now')).toBeDisabled();
    await expect(page.getByLabel(reason)).toHaveValue('Fever');
    await day(page, at).click();
    await expect(time(page, at)).toHaveAttribute('aria-pressed', 'false');
  });

  test('a second time replaces the first', async ({ open }) => {
    const page = await open(await patient());
    const a = await slot();
    const b = await slot();
    await pick(page, a);
    await pick(page, b);
    await expect(page.getByText(`${formatDate(b, { weekday: 'short', day: 'numeric', month: 'short' })}, ${formatTime(b)}`)).toBeVisible();
    await expect(page.getByRole('button', { pressed: true, name: /AM|PM/ })).toHaveCount(1);
  });

  test('changing the visit type clears the time and keeps the rest', async ({ open }) => {
    const page = await open(await patient());
    await pick(page, await slot());
    await page.getByLabel(reason).fill('Cough');
    await button(page, 'Female').click();
    await button(page, 'Video call').click();
    await expect(button(page, 'Book now')).toBeDisabled();
    await expect(button(page, 'Pay at clinic')).toHaveCount(0);
    await expect(page.getByLabel(reason)).toHaveValue('Cough');
    await expect(button(page, 'Female')).toHaveAttribute('aria-pressed', 'true');
    await button(page, 'At the clinic').click();
    await expect(button(page, 'Pay at clinic')).toBeDisabled();
  });

  test('a time taken by someone else is refused, cleared and crossed out, and the form stays', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    const at = await slot();
    await pick(page, at);
    await page.getByLabel(reason).fill('Back pain');
    await hold(await patient(), { scheduledAt: at });
    await button(page, 'Pay at clinic').click();
    await expect(page.getByRole('alert').filter({ hasText: /\w/ })).toBeVisible();
    await expect(time(page, at)).toBeDisabled();
    await expect(button(page, 'Book now')).toBeDisabled();
    await expect(page.getByLabel(reason)).toHaveValue('Back pain');
    const other = await slot();
    await pick(page, other);
    await expect(page.locator('form [role=alert]')).toHaveCount(0);
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    expect((await visitsOf(p.id)).map((v) => v.scheduledAt.toISOString())).toEqual([other]);
  });

  test('a lost connection keeps the time and the form, and the next press books once', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    const at = await slot();
    await pick(page, at);
    await page.getByLabel(reason).fill('Rash');
    await page.route('**/api/bookings', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
    await button(page, 'Pay at clinic').click();
    await expect(page.getByText('No connection. Check your internet and try again.')).toBeVisible();
    await page.unroute('**/api/bookings');
    await expect(time(page, at)).toHaveAttribute('aria-pressed', 'true');
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    expect(await visitsOf(p.id)).toHaveLength(1);
  });

  test('pressing Pay at clinic twice books once', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'Pay at clinic').dblclick();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    expect(await visitsOf(p.id)).toHaveLength(1);
  });

  test('a slow answer for an earlier day never shows under the chosen day', async ({ open }) => {
    const page = await open(await patient());
    await ready(page);
    const days = page.getByRole('group', { name: 'Day' }).getByRole('button');
    let first = true;
    await page.route('**/api/appointments?slots=true**', async (r) => {
      if (first) {
        first = false;
        await new Promise((f) => setTimeout(f, 1500));
        return r.fulfill({ json: { slots: [] } }).catch(() => {});
      }
      return r.continue();
    });
    await days.nth(3).click();
    await days.nth(4).click();
    await expect(page.locator('#book').getByText('Morning', { exact: true })).toBeVisible();
    await page.waitForTimeout(1700);
    await expect(page.locator('#book').getByText('Morning', { exact: true })).toBeVisible();
    await expect(days.nth(4)).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('who the visit is for', () => {
  test('each person keeps their own birth date and sex when switching', async ({ open }) => {
    const page = await open(await patient());
    await ready(page);
    await page.getByLabel('Day of birth').fill('5');
    await page.getByLabel('Month of birth').selectOption('March');
    await page.getByLabel('Year of birth').fill('1980');
    await button(page, 'Male').click();
    await button(page, 'For a family member').click();
    await expect(page.getByLabel('Year of birth')).toHaveValue('');
    await expect(button(page, 'Male')).toHaveAttribute('aria-pressed', 'false');
    await page.getByLabel('Their full name').fill('Tara');
    await page.getByLabel('Day of birth').fill('9');
    await page.getByLabel('Month of birth').selectOption('June');
    await page.getByLabel('Year of birth').fill('2015');
    await button(page, 'Female').click();
    await button(page, 'For me').click();
    await expect(page.getByLabel('Year of birth')).toHaveValue('1980');
    await expect(button(page, 'Male')).toHaveAttribute('aria-pressed', 'true');
    await button(page, 'For a family member').click();
    await expect(page.getByLabel('Their full name')).toHaveValue('Tara');
    await expect(page.getByLabel('Year of birth')).toHaveValue('2015');
  });

  test('a family member typed and then dropped is not booked', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'For a family member').click();
    await page.getByLabel('Their full name').fill('Tara');
    await button(page, 'Female').click();
    await button(page, 'For me').click();
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    const [v] = await visitsOf(p.id);
    expect([v.bookedForName, v.relation, v.gender]).toEqual([p.name, 'Self', null]);
  });

  test('a family visit saves the family member', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'For a family member').click();
    await page.getByLabel('Their full name').fill('Tara Rao');
    await page.getByLabel('Relation').selectOption('Parent');
    await page.getByLabel('Day of birth').fill('9');
    await page.getByLabel('Month of birth').selectOption('June');
    await page.getByLabel('Year of birth').fill('1955');
    await button(page, 'Pay at clinic').click();
    await expect(page.getByText(/^Tara Rao, /).first()).toBeVisible();
    const [v] = await visitsOf(p.id);
    expect([v.bookedForName, v.relation]).toEqual(['Tara Rao', 'Parent']);
    expect(v.dateOfBirth).toBeTruthy();
  });

  test('a name of only spaces is not accepted', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'For a family member').click();
    await page.getByLabel('Their full name').fill('   ');
    await button(page, 'Pay at clinic').click();
    await expect(page.getByText('Enter the name of the person the visit is for.')).toBeVisible();
    expect(await visitsOf(p.id)).toHaveLength(0);
  });

  test('pressing the chosen sex again takes it away', async ({ open }) => {
    const page = await open(await patient());
    await ready(page);
    await button(page, 'Other').click();
    await button(page, 'Other').click();
    await expect(button(page, 'Other')).toHaveAttribute('aria-pressed', 'false');
  });

  for (const [d, m, y] of [['31', 'February', '1990'], ['1', 'January', '1899'], ['1', 'January', '2999'], ['0', 'May', '1990']]) {
    test(`${d} ${m} ${y} is flagged as a wrong birth date`, async ({ open }) => {
      const page = await open(await patient());
      await ready(page);
      await page.getByLabel('Day of birth').fill(d);
      await page.getByLabel('Month of birth').selectOption(m);
      await page.getByLabel('Year of birth').fill(y);
      await expect(page.getByText('Check this date')).toBeVisible();
    });
  }
});

test.describe('after booking', () => {
  test('Book another starts clean, keeps the person’s own details, and both visits are listed', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'Male').click();
    await button(page, 'For a family member').click();
    await page.getByLabel('Their full name').fill('Tara');
    await page.getByLabel(reason).fill('Fever');
    await button(page, 'Pay at clinic').click();
    await button(page, 'Book another').click();
    await expect(button(page, 'For me')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel(reason)).toHaveValue('');
    await expect(button(page, 'Male')).toHaveAttribute('aria-pressed', 'true');
    await expect(button(page, 'Book now')).toBeDisabled();
    await button(page, 'For a family member').click();
    await expect(page.getByLabel('Their full name')).toHaveValue('');
    await button(page, 'For me').click();
    await pick(page, await slot());
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    await expect(page.locator('#visits li').filter({ hasText: 'booking code' })).toHaveCount(2);
  });

  test('cancelling the visit takes the confirmation away and frees the time', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    const at = await slot();
    await pick(page, at);
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    const asked = answer(page, false);
    await page.locator('#visits').getByRole('button', { name: 'Cancel' }).click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    answer(page, true);
    await page.locator('#visits').getByRole('button', { name: 'Cancel' }).click();
    await expect(heading(page, 'Book a visit')).toBeVisible();
    await expect(page.locator('#visits').getByText('Cancelled')).toBeVisible();
    expect(asked).toHaveLength(1);
    await pick(page, at);
  });

  test('a visit cancelled by the clinic is no longer shown as booked', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    const [v] = await visitsOf(p.id);
    await ok(await reception(), 'PATCH', `/api/appointments/${v.id}`, { status: 'CANCELLED' });
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(heading(page, 'Book a visit')).toBeVisible();
  });

  test('a reload shows the visit in the list, not a second confirmation', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    await page.reload();
    await expect(heading(page, 'Book a visit')).toBeVisible();
    await expect(page.locator('#visits').getByText(/booking code/)).toHaveCount(1);
  });

  test('looking at another page and coming back keeps a half-filled form', async ({ open }) => {
    const page = await open(await patient());
    const at = await slot();
    await pick(page, at);
    await page.getByLabel(reason).fill('Knee pain');
    await page.evaluate(() => (window as unknown as { next?: { router?: { push: (url: string) => void } } }).next?.router?.push('/about'));
    await expect(page).toHaveURL(/about/);
    await page.goBack();
    await expect(page.getByLabel(reason)).toHaveValue('Knee pain');
    await expect(button(page, 'Book now')).toBeEnabled();
  });

  test('a cancelled visit offers no buttons, and a checked-in one cannot be cancelled', async ({ open }) => {
    const p = await patient();
    await visit(p, { status: 'CANCELLED' });
    await visit(p, { status: 'CHECKED_IN', tokenNumber: 901 });
    const page = await open(p);
    await expect(page.locator('#visits').getByText('Cancelled')).toBeVisible();
    await expect(page.getByLabel('Token 901')).toBeVisible();
    await expect(page.locator('#visits').getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  });
});

test.describe('signing in while booking', () => {
  test('the time and form stay, and the visit is booked after signing in', async ({ open }) => {
    const p = await patient();
    const page = await open(null);
    const at = await slot();
    await pick(page, at);
    await page.getByLabel(reason).fill('Headache');
    await button(page, 'Pay at clinic').click();
    await signIn(page, p.phoneNumber);
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    const [v] = await visitsOf(p.id);
    expect([v.scheduledAt.toISOString(), v.chiefComplaint]).toEqual([at, "Headache"]);
  });

  test('a new person can create an account on the way', async ({ open }) => {
    const phone = await newPhone();
    const name = await newName();
    const page = await open(null);
    await pick(page, await slot());
    await button(page, 'Pay at clinic').click();
    await signIn(page, phone);
    await expect(page.getByText('Your number is confirmed.')).toBeVisible();
    await page.getByLabel('Full name').fill(name);
    await button(page, 'Create account').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    await expect(page.getByText(name).first()).toBeVisible();
  });

  for (const how of ['the cross', 'Escape', 'a click outside']) {
    test(`closing sign-in with ${how} means a later sign-in does not book`, async ({ open }) => {
      const p = await patient();
      const page = await open(null);
      await pick(page, await slot());
      await page.getByLabel(reason).fill('Sore throat');
      await button(page, 'Pay at clinic').click();
      await expect(dialog(page)).toBeVisible();
      if (how === 'Escape') await page.keyboard.press('Escape');
      else if (how === 'the cross') await dialog(page).getByRole('button', { name: 'Close' }).click();
      else await page.mouse.click(5, 5);
      await expect(dialog(page)).toHaveCount(0);
      await button(page, 'Sign in').click();
      await signIn(page, p.phoneNumber);
      await expect(button(page, 'Sign out')).toBeVisible();
      await expect(page.getByLabel(reason)).toHaveValue('Sore throat');
      await page.waitForTimeout(800);
      expect(await visitsOf(p.id)).toHaveLength(0);
      await button(page, 'Pay at clinic').click();
      await expect(heading(page, 'Your visit is booked')).toBeVisible();
    });
  }

  test('a session that ended keeps the form and carries on after signing in again', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await page.getByLabel(reason).fill('Dizzy');
    await page.context().clearCookies();
    await button(page, 'Pay at clinic').click();
    await expect(page.getByText(/You were signed out/)).toBeVisible();
    await signIn(page, p.phoneNumber);
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    expect((await visitsOf(p.id)).map((v) => v.chiefComplaint)).toEqual(['Dizzy']);
  });

  test('if someone else signs in instead, nothing is booked and they see an empty form', async ({ open }) => {
    const first = await patient();
    const second = await patient();
    const page = await open(first);
    await pick(page, await slot());
    await page.getByLabel(reason).fill('Private matter');
    await page.context().clearCookies();
    await button(page, 'Pay at clinic').click();
    await signIn(page, second.phoneNumber);
    await expect(button(page, 'Sign out')).toBeVisible();
    await expect(page.getByLabel(reason)).toHaveValue('');
    await page.waitForTimeout(800);
    expect([...(await visitsOf(first.id)), ...(await visitsOf(second.id))]).toHaveLength(0);
  });

  test('signing out clears the form and the visits', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await page.getByLabel(reason).fill('Private matter');
    await button(page, 'Sign out').click();
    await expect(page.getByLabel(reason)).toHaveValue('');
    await expect(heading(page, 'My visits')).toHaveCount(0);
  });

  test('signing out clears a confirmation, and the next person does not see it', async ({ open }) => {
    const page = await open(await patient());
    await pick(page, await slot());
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    await button(page, 'Sign out').click();
    await expect(heading(page, 'Book a visit')).toBeVisible();
    await button(page, 'Sign in').click();
    await signIn(page, (await patient()).phoneNumber);
    await expect(page.getByText('Your visits and prescriptions will appear here after you book.')).toBeVisible();
    await expect(heading(page, 'Book a visit')).toBeVisible();
  });

  test('staff signed in on the patient site are told to use their own screen', async ({ open }) => {
    const page = await open(await reception());
    await pick(page, await slot());
    await button(page, 'Pay at clinic').click();
    await expect(page.getByText(/signed in with a staff account/)).toBeVisible();
    await expect(heading(page, 'My visits')).toHaveCount(0);
  });
});

test.describe('paying online', () => {
  test('pay, and the visit is booked', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'Book now').click();
    await pay(page, await payWindow(page));
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    await expect(page.locator('#visits').getByText('₹500 paid')).toBeVisible();
    expect(await visitsOf(p.id)).toHaveLength(1);
  });

  test('closing the payment window keeps the time, and paying again works', async ({ open }) => {
    const page = await open(await patient());
    await pick(page, await slot());
    await button(page, 'Book now').click();
    await payWindow(page);
    await closePayWindow(page);
    await expect(heading(page, 'Pay to finish booking')).toBeVisible();
    await button(page, /^Pay ₹500/).click();
    await pay(page, await payWindow(page, 2));
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
  });

  test('a failed payment says why, and pay at clinic still works', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'Book now').click();
    await payWindow(page);
    await closePayWindow(page, 'Your bank declined it.');
    await expect(page.getByText('The payment did not go through. Your bank declined it.')).toBeVisible();
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    await expect(page.getByText('Pay ₹500 at reception when you arrive')).toBeVisible();
    expect((await visitsOf(p.id))[0].paidAt).toBeNull();
  });

  test('Choose another time lets the first go, keeps the form, and can be pressed twice', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    const at = await slot();
    await pick(page, at);
    await page.getByLabel(reason).fill('Ear ache');
    await button(page, 'Book now').click();
    await payWindow(page);
    await closePayWindow(page);
    await button(page, 'Choose another time').dblclick();
    await expect(heading(page, 'Book a visit')).toBeVisible();
    await expect(page.getByLabel(reason)).toHaveValue('Ear ache');
    await day(page, at).click();
    await expect(time(page, at)).toBeEnabled();
    const other = await slot();
    await pick(page, other);
    await button(page, 'Pay at clinic').click();
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
    expect((await visitsOf(p.id)).map((v) => v.scheduledAt.toISOString())).toEqual([other]);
  });

  test('a reload while paying brings the same time back', async ({ open }) => {
    const page = await open(await patient());
    const at = await slot();
    await pick(page, at);
    await button(page, 'Book now').click();
    await payWindow(page);
    await page.reload();
    await expect(heading(page, 'Pay to finish booking')).toBeVisible();
    await expect(page.getByText(new RegExp(` at ${formatTime(at)}`)).first()).toBeVisible();
    await button(page, /^Pay ₹500/).click();
    await pay(page, await payWindow(page));
    await expect(heading(page, 'Your visit is booked')).toBeVisible();
  });

  test('signing out while paying hides it; signing in again brings it back', async ({ open }) => {
    const p = await patient();
    const page = await open(p);
    await pick(page, await slot());
    await button(page, 'Book now').click();
    await payWindow(page);
    await closePayWindow(page);
    await button(page, 'Sign out').click();
    await expect(heading(page, 'Book a visit')).toBeVisible();
    await button(page, 'Sign in').click();
    await signIn(page, (await patient()).phoneNumber);
    await expect(heading(page, 'My visits')).toBeVisible();
    await expect(heading(page, 'Book a visit')).toBeVisible();
    await button(page, 'Sign out').click();
    await button(page, 'Sign in').click();
    await signIn(page, p.phoneNumber);
    await expect(heading(page, 'Pay to finish booking')).toBeVisible();
  });

  test('a video call can only be paid online', async ({ open }) => {
    const page = await open(await patient());
    await ready(page);
    await button(page, 'Video call').click();
    await pick(page, await slot());
    await expect(button(page, 'Pay at clinic')).toHaveCount(0);
    await button(page, 'Book now').click();
    const order = await payWindow(page);
    await closePayWindow(page);
    await expect(button(page, 'Pay at clinic')).toHaveCount(0);
    await button(page, /^Pay ₹500/).click();
    await pay(page, order);
    await expect(page.locator('#visits').getByRole('link', { name: 'Join video call' })).toBeVisible();
  });
});
