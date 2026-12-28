import { chemist, db, doctor, expect, test } from '../screens/lib';

test('doctor Profile and Details: lost connection and 500 error keep typed text, succeed on retry, and restore seeded values', async ({ open }) => {
  const d = await doctor();
  const seeded = await db.doctorProfile.findUniqueOrThrow({ where: { id: d.doctorId! } });
  const seededPage = await db.doctorPage.findUnique({ where: { doctorId: d.doctorId! } });

  const page = await open(d, '/doctor/profile');
  const profileForm = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Prescription letterhead' }) });
  const bio = profileForm.getByLabel('About you');
  await expect(bio).toBeVisible();
  await bio.fill('Temp offline bio');

  // Profile: lost connection -> 500 -> success
  await page.route('**/api/doctor/profile', (r) => (r.request().method() === 'PATCH' ? r.abort() : r.continue()));
  await profileForm.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(profileForm.getByText('No connection. Check your internet and try again.')).toBeVisible();
  await expect(bio).toHaveValue('Temp offline bio');
  expect((await db.doctorProfile.findUniqueOrThrow({ where: { id: d.doctorId! } })).bio).toBe(seeded.bio);

  await page.unroute('**/api/doctor/profile');
  await page.route('**/api/doctor/profile', (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 500, json: { error: 'Server error' } }) : r.continue()));
  await profileForm.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(profileForm.getByText('Server error')).toBeVisible();
  await expect(bio).toHaveValue('Temp offline bio');

  await page.unroute('**/api/doctor/profile');
  await profileForm.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(profileForm.getByText('Saved')).toBeVisible();
  expect((await db.doctorProfile.findUniqueOrThrow({ where: { id: d.doctorId! } })).bio).toBe('Temp offline bio');

  // Details: lost connection -> 500 -> success
  const detailsForm = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Details' }) });
  const lang = detailsForm.getByLabel('Languages you speak');
  await lang.fill('English, Kannada');

  await page.route('**/api/doctor/page', (r) => (r.request().method() === 'PATCH' ? r.abort() : r.continue()));
  await detailsForm.getByRole('button', { name: 'Save details', exact: true }).click();
  await expect(detailsForm.getByText('No connection. Check your internet and try again.')).toBeVisible();
  await expect(lang).toHaveValue('English, Kannada');

  await page.unroute('**/api/doctor/page');
  await page.route('**/api/doctor/page', (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 500, json: { error: 'Server error' } }) : r.continue()));
  await detailsForm.getByRole('button', { name: 'Save details', exact: true }).click();
  await expect(detailsForm.getByText('Server error')).toBeVisible();
  await expect(lang).toHaveValue('English, Kannada');

  await page.unroute('**/api/doctor/page');
  await detailsForm.getByRole('button', { name: 'Save details', exact: true }).click();
  await expect(detailsForm.getByText('Saved')).toBeVisible();
  expect((await db.doctorPage.findUniqueOrThrow({ where: { doctorId: d.doctorId! } })).languages).toBe('English, Kannada');

  // Restore seeded values cleanly
  await bio.fill(seeded.bio ?? '');
  await profileForm.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(profileForm.getByText('Saved')).toBeVisible();
  await lang.fill(seededPage?.languages ?? '');
  await detailsForm.getByRole('button', { name: 'Save details', exact: true }).click();
  await expect(detailsForm.getByText('Saved')).toBeVisible();
});

test('chemist Shop Save: lost connection and 500 error keep typed text, succeed on retry, and restore previous shop details', async ({ open }) => {
  const c = await chemist();
  const prev = await db.chemistShop.findUnique({ where: { id: 1 } });
  const page = await open(c, '/chemist/shop');
  const name = page.getByLabel('Shop name');
  await expect(name).toBeVisible();
  await name.fill('Retry Shop');

  await page.route('**/api/chemist/shop', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()));
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('No connection. Check your internet and try again.')).toBeVisible();
  await expect(name).toHaveValue('Retry Shop');

  await page.unroute('**/api/chemist/shop');
  await page.route('**/api/chemist/shop', (r) => (r.request().method() === 'PUT' ? r.fulfill({ status: 500, json: { error: 'Server error' } }) : r.continue()));
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Server error')).toBeVisible();
  await expect(name).toHaveValue('Retry Shop');

  await page.unroute('**/api/chemist/shop');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved')).toBeVisible();
  expect((await db.chemistShop.findUnique({ where: { id: 1 } }))?.name).toBe('Retry Shop');

  if (prev) {
    await db.chemistShop.update({ where: { id: 1 }, data: { name: prev.name, address: prev.address, phone: prev.phone, licenceNumber: prev.licenceNumber, gstin: prev.gstin } });
  } else {
    await db.chemistShop.deleteMany({ where: { id: 1 } });
  }
});
