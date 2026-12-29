import { clinicDate, formatTime } from '@/lib/clinic-time';
import { button, db, dialog, doctor, expect, getVisit, patient, slot, test, visit, bookingsOn } from './lib';

test('the medicine "For" is a whole number of days, and tests come from a list or are typed in', async ({ open }) => {
  const p = await patient();
  const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 830 });
  const page = await open(await doctor(), `/doctor/visits/${v.id}`);
  await page.getByRole('combobox', { name: 'Medicine 1', exact: true }).fill('Tab. Days 10 mg');
  await expect(page.getByLabel('For', { exact: true })).toHaveValue('5');
  await page.getByLabel('For', { exact: true }).fill('3');
  await expect(page.getByLabel('For', { exact: true })).toHaveValue('3');

  await page.getByRole('combobox', { name: 'Add a test', exact: true }).selectOption('Lipid profile');
  await page.getByLabel('Other test', { exact: true }).fill('Fitness check');
  await page.getByLabel('Other test', { exact: true }).press('Enter');
  await expect(page.getByRole('list', { name: 'Tests asked for' })).toContainText('Lipid profile');
  await expect(page.getByRole('list', { name: 'Tests asked for' })).toContainText('Fitness check');

  await button(page, 'Save draft').click();
  await expect(page.getByText('Draft saved')).toBeVisible();
  const saved = await getVisit(v.id);
  expect(saved.prescription?.items[0]?.duration).toBe('3 days');
  expect(saved.prescription?.investigations).toBe('Lipid profile, Fitness check');
});

test('a patient changes a booked visit to a free time, and to a video call', async ({ open }) => {
  const p = await patient();
  // Paid online, so it may become a video call.
  const v = await visit(p, { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: new Date(await slot()), paidAt: new Date(), paymentMethod: 'RAZORPAY', feeAmount: 500 });
  const page = await open(p, '/');
  const list = (await bookingsOn(page));
  await list.getByRole('button', { name: 'Change', exact: true }).click();
  await list.getByRole('button', { name: 'Video call', exact: true }).click();

  const iso = await slot();
  const n = Math.round((+new Date(clinicDate(iso)) - +new Date(clinicDate())) / 86_400_000);
  await list.getByRole('group', { name: 'Day' }).getByRole('button').nth(n).click();
  await list.getByRole('button', { name: formatTime(iso), exact: true }).click();
  await list.getByRole('button', { name: 'Save the new time', exact: true }).click();

  await expect.poll(async () => (await getVisit(v.id)).appointmentType).toBe('ONLINE');
  expect((await getVisit(v.id)).scheduledAt.toISOString()).toBe(iso);
});

test('deleting data needs the word DELETE in our own dialog, then the account is removed and the patient is signed out', async ({ open }) => {
  const p = await patient();
  await visit(p, { status: 'COMPLETED', scheduledAt: new Date(Date.now() - 86_400_000), chiefComplaint: 'Old visit' });
  const page = await open(p, '/bookings');
  await button(page, 'Delete my account and data').click();
  const d = dialog(page);
  await expect(d).toContainText('within 2 working days');
  const remove = d.getByRole('button', { name: 'Delete my data', exact: true });
  await expect(remove).toBeDisabled();
  await d.getByRole('textbox').fill('delete');
  await expect(remove).toBeDisabled();
  await d.getByRole('textbox').fill('DELETE');
  await remove.click();
  await expect.poll(async () => db.user.findUnique({ where: { id: p.id } })).toBeNull();
  await expect(page.getByText('Sign in to see your bookings')).toBeVisible();
});
