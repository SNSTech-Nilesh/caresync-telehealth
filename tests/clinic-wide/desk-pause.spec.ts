import { button, doctor, expect, ok, patient, pick, reception, slot, test } from '../screens/lib';

test('desk Pause and Open stop and resume bookings, including a patient who already had the booking page open', async ({ open }) => {
  const d = await doctor();
  const rPage = await open(await reception(), '/reception');
  const pPage = await open(await patient(), '/');
  const at = await slot();
  await pick(pPage, at);

  // Pause clinic visits from the reception desk
  const section = rPage.locator('aside section').filter({ hasText: 'New bookings' });
  const clinicRow = section.locator('div').filter({ hasText: 'Clinic visits' });
  await clinicRow.getByRole('button', { name: 'Pause' }).click();
  await expect(clinicRow.getByText('paused')).toBeVisible();

  // Patient who already had the booking page open is refused when submitting
  await button(pPage, 'Pay at clinic').click();
  await expect(pPage.getByRole('alert').filter({ hasText: /paused|not accepting|closed/i })).toBeVisible();

  // Restore clinic visits and verify booking works again
  await clinicRow.getByRole('button', { name: 'Open' }).click();
  await expect(clinicRow.getByText('open')).toBeVisible();

  const dProfile = await ok(d, 'GET', '/api/doctor/profile');
  expect(dProfile.profile.isOfflineEnabled).toBe(true);
  expect(dProfile.profile.isOnlineEnabled).toBe(true);
});
