import { doctor, expect, test } from '../screens/lib';

test('doctor profile and details: Saved disappears on the next edit, and seeded profile is restored', async ({ open }) => {
  const page = await open(await doctor(), '/doctor/profile');
  const profileForm = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Prescription letterhead' }) });
  const bio = profileForm.getByLabel('About you');
  await expect(bio).toBeVisible();
  const oldBio = await bio.inputValue();

  await bio.fill('Experienced physician caring for families.');
  await profileForm.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(profileForm.getByText('Saved')).toBeVisible();
  await bio.fill(oldBio);
  await expect(profileForm.getByText('Saved')).toHaveCount(0);
  await profileForm.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(profileForm.getByText('Saved')).toBeVisible();

  const detailsForm = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Details' }) });
  const lang = detailsForm.getByLabel('Languages you speak');
  const oldLang = await lang.inputValue();
  await lang.fill('English, Hindi');
  await detailsForm.getByRole('button', { name: 'Save details', exact: true }).click();
  await expect(detailsForm.getByText('Saved')).toBeVisible();
  await lang.fill(oldLang);
  await expect(detailsForm.getByText('Saved')).toHaveCount(0);
  await detailsForm.getByRole('button', { name: 'Save details', exact: true }).click();
  await expect(detailsForm.getByText('Saved')).toBeVisible();
});
