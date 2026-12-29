import { CODE, button, chemist, doctor, expect, newName, newPhone, patient, reception, signIn, test, visit } from './lib';

test.describe('sign-in', () => {
  test('wrong number, wrong code, then right code', async ({ open }) => {
    const p = await patient();
    const page = await open(null, '/login');
    await page.getByLabel('Mobile number').fill('12345');
    await button(page, 'Send code').click();
    await expect(page.locator('p[role="alert"]')).toHaveText('Enter a valid 10-digit mobile number.');

    await page.getByLabel('Mobile number').fill(p.phoneNumber);
    await button(page, 'Send code').click();
    await page.getByLabel(/^Code sent to/).fill('000000');
    await page.locator('#main').getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.locator('p[role="alert"]')).toHaveText('The code you entered is incorrect.');

    await page.getByLabel(/^Code sent to/).fill(CODE);
    await page.locator('#main').getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(button(page, 'Sign out')).toBeVisible();
  });

  test('Use a different number clears the code; switch between Sign in and Create an account', async ({ open }) => {
    const p = await patient();
    const page = await open(null, '/login');
    await button(page, 'Create an account').click();
    await expect(page.getByLabel('Full name')).toBeVisible();
    await page.locator('#main').getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByLabel('Full name')).toHaveCount(0);

    await page.getByLabel('Mobile number').fill(p.phoneNumber);
    await button(page, 'Send code').click();
    await page.getByLabel(/^Code sent to/).fill('999999');
    await button(page, 'Use a different number').click();
    await expect(page.getByLabel('Mobile number')).toBeVisible();
    await button(page, 'Send code').click();
    await expect(page.getByLabel(/^Code sent to/)).toHaveValue('');
  });

  test('a new number is asked for a name; an existing number signs straight in', async ({ open }) => {
    const freshPhone = await newPhone();
    const freshName = await newName();
    const page = await open(null, '/login');
    await signIn(page, freshPhone);
    await expect(page.getByText('Your number is confirmed. Add your name to finish creating your account.')).toBeVisible();
    await page.getByLabel('Full name').fill(freshName);
    await button(page, 'Create account').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(button(page, 'Sign out')).toBeVisible();

    await button(page, 'Sign out').click();
    await page.goto('/login');
    await signIn(page, freshPhone);
    await expect(page).toHaveURL(/\/$/);
    await expect(button(page, 'Sign out')).toBeVisible();
  });

  test('staff page opened by wrong role shows sign-in; number without staff account is refused', async ({ open }) => {
    const p = await patient();
    const page = await open(p, '/reception');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByText(/not a reception account/i)).toBeVisible();
    await signIn(page, p.phoneNumber);
    await expect(page.locator('p[role="alert"]')).toContainText(/has no staff account|belongs to a patient account/i);
  });

  test('signing out then browser Back shows no private data across all areas', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 710, chiefComplaint: 'Secret complaint' });

    // Doctor: visit screen & patient record
    const dPage = await open(await doctor(), `/doctor/visits/${v.id}`);
    await expect(dPage.getByRole('heading', { level: 1, name: p.name })).toBeVisible();
    await dPage.getByRole('link', { name: 'Full record' }).click();
    await expect(dPage).toHaveURL(new RegExp(`/doctor/patients/${p.id}`));
    await expect(dPage.getByRole('heading', { level: 1, name: p.name })).toBeVisible();
    await button(dPage, 'Sign out').click();
    await expect(dPage.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await dPage.goBack();
    await expect(dPage.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(dPage.getByText('Secret complaint')).toHaveCount(0);

    // Reception
    const rPage = await open(await reception(), '/reception');
    await expect(rPage.getByRole('heading', { level: 1 })).toBeVisible();
    await rPage.getByRole('link', { name: /^Leads/ }).click();
    await expect(rPage).toHaveURL(/\/reception\/leads/);
    await button(rPage, 'Sign out').click();
    await expect(rPage.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await rPage.goBack();
    await expect(rPage.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(rPage.getByRole('table')).toHaveCount(0);

    // Chemist
    const cPage = await open(await chemist(), '/chemist');
    await expect(cPage.getByRole('region', { name: 'Prescriptions' })).toBeVisible();
    await cPage.getByRole('link', { name: 'Bills', exact: true }).click();
    await expect(cPage).toHaveURL(/\/chemist\/sales/);
    await button(cPage, 'Sign out').click();
    await expect(cPage.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await cPage.goBack();
    await expect(cPage.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(cPage.getByRole('table')).toHaveCount(0);

    // Patient on public site
    const pPage = await open(p, '/');
    await pPage.goto('/bookings');
    await expect(pPage.getByRole('heading', { name: 'Bookings', exact: true })).toBeVisible();
    await pPage.evaluate(() => (window as unknown as { next?: { router?: { push: (u: string) => void } } }).next?.router?.push('/about'));
    await expect(pPage).toHaveURL(/\/about/);
    await button(pPage, 'Sign out').click();
    await pPage.goBack();
    await expect(pPage.getByText('Sign in to see your bookings')).toBeVisible();
    await expect(pPage.getByText('Secret complaint')).toHaveCount(0);
  });

  test('a session that ends on each staff screen without reload returns to sign-in', async ({ open }) => {
    const p = await patient();
    const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 711 });
    const d = await doctor();
    const r = await reception();
    const c = await chemist();

    const screens: { who: typeof d; path: string; ready: (page: import('@playwright/test').Page) => Promise<void>; trigger: (page: import('@playwright/test').Page) => Promise<unknown> }[] = [
      { who: r, path: '/reception', ready: async (pg) => expect(pg.getByRole('heading', { level: 1 })).toBeVisible(), trigger: (pg) => button(pg, 'Next day').click() },
      { who: r, path: '/reception/leads', ready: async (pg) => expect(pg.getByRole('heading', { name: 'Leads' })).toBeVisible(), trigger: async (pg) => pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))) },
      { who: d, path: '/doctor/dashboard', ready: async (pg) => expect(pg.getByRole('heading', { level: 1 })).toBeVisible(), trigger: async (pg) => pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))) },
      { who: d, path: '/doctor/patients', ready: async (pg) => expect(pg.getByPlaceholder('Mobile number or name')).toBeVisible(), trigger: (pg) => pg.getByPlaceholder('Mobile number or name').fill('expiredtest') },
      { who: d, path: `/doctor/patients/${p.id}`, ready: async (pg) => expect(pg.getByRole('heading', { level: 1, name: p.name })).toBeVisible(), trigger: (pg) => pg.getByRole('link', { name: 'All patients' }).click() },
      { who: d, path: '/doctor/earnings', ready: async (pg) => expect(pg.getByText('Fees collected', { exact: true })).toBeVisible(), trigger: (pg) => button(pg, 'Previous month').click() },
      { who: d, path: '/doctor/staff', ready: async (pg) => expect(pg.getByRole('heading', { name: 'Staff', exact: true })).toBeVisible(), trigger: async (pg) => { await pg.getByLabel('Name').fill('X'); await pg.getByLabel('Mobile number').fill('9999900001'); await button(pg, 'Add').click(); } },
      { who: d, path: '/doctor/profile', ready: async (pg) => expect(pg.getByRole('heading', { name: 'Prescription letterhead' })).toBeVisible(), trigger: (pg) => button(pg, 'Save changes').click({ timeout: 3_000 }).catch(() => undefined) },
      { who: c, path: '/chemist', ready: async (pg) => expect(pg.getByPlaceholder('Name, mobile or RX number')).toBeVisible(), trigger: (pg) => button(pg, 'Previous day').click() },
      { who: c, path: '/chemist/stock', ready: async (pg) => expect(pg.getByRole('heading', { name: 'Stock' })).toBeVisible(), trigger: async (pg) => { await button(pg, 'Add stock').click(); await pg.getByLabel('Batch no.').fill('B1'); await pg.getByLabel('Expiry month').selectOption('06'); await pg.getByLabel('Expiry year').selectOption(String(new Date().getFullYear() + 2)); await pg.getByLabel('Medicine, with strength').selectOption('__new'); await pg.getByLabel('New medicine, with strength').fill('Tab. ExpireCheck'); await pg.getByLabel('Strips received').fill('1'); await pg.getByLabel('MRP of one strip, ₹').fill('10'); await pg.getByRole('dialog').getByRole('button', { name: /^Add / }).click(); } },
      { who: c, path: '/chemist/sales', ready: async (pg) => expect(pg.getByText('Taken this day')).toBeVisible(), trigger: (pg) => button(pg, 'Previous day').click() },
      { who: c, path: '/chemist/shop', ready: async (pg) => expect(pg.getByLabel('Shop name')).toBeVisible(), trigger: async (pg) => { await pg.getByLabel('Shop name').fill('Test Shop'); await button(pg, 'Save').click(); } },
    ];

    for (const s of screens) {
      const page = await open(s.who, s.path);
      await s.ready(page);
      await page.context().clearCookies();
      await s.trigger(page);
      await expect(page.getByRole('heading', { name: 'Sign in' }), `screen ${s.path} did not return to sign-in`).toBeVisible();
    }

    // Visit screen: type first, session ends on Save draft, sign back in as same doctor, writing is restored
    const vPage = await open(d, `/doctor/visits/${v.id}`);
    await expect(vPage.getByRole('textbox', { name: 'Diagnosis' })).toBeVisible();
    await vPage.getByRole('textbox', { name: 'Diagnosis' }).fill('Keep across sign-in');
    await vPage.context().clearCookies();
    await button(vPage, 'Save draft').click();
    await expect(vPage.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await signIn(vPage, d.phoneNumber);
    await expect(vPage.getByText('Your unsaved changes are back. Save or send them when you are ready.')).toBeVisible();
    await expect(vPage.getByRole('textbox', { name: 'Diagnosis' })).toHaveValue('Keep across sign-in');
  });

  test('signing out in one tab signs out the other', async ({ open }) => {
    const r = await reception();
    const page1 = await open(r, '/reception');
    const context = page1.context();
    const page2 = await context.newPage();
    await page2.goto(page1.url());
    await expect(page1.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page2.getByRole('heading', { level: 1 })).toBeVisible();

    await button(page1, 'Sign out').click();
    await expect(page1.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page2.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});
