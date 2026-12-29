import { clinicDate, clinicInstant, formatTime } from '@/lib/clinic-time';
import { db, dialog, expect, getVisit, newPhone, ok, patient, reception, rowAction, test, visit } from './lib';

// The desk is used later in the day, so the morning slot is already in the past when it is given away.
const LATER_TODAY = () => clinicInstant(clinicDate(), '19:00');

async function giveTo(page: import('@playwright/test').Page, name: string) {
  const d = dialog(page);
  await d.getByLabel('Mobile number').fill((await newPhone()).slice(3));
  await d.getByLabel('Patient’s name').fill(name);
  await d.getByRole('button', { name: /^Book / }).click();
  await expect(d).toHaveCount(0, { timeout: 10_000 });
}

test('a no-show gives the slot to someone else on the desk, even when the time has passed', async ({ open }) => {
  // The last slot of the day: other tests in this run use the early ones, so this one is not shared.
  const all = (await ok(null, 'GET', `/api/appointments?slots=true&type=OFFLINE&date=${clinicDate()}`)).slots;
  const first = all[all.length - 1];
  const p = await patient();
  const v = await visit(p, { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: new Date(first.isoString) });
  const page = await open(await reception(), '/reception');
  await page.clock.setSystemTime(LATER_TODAY());

  const row = page.locator('tbody tr').filter({ hasText: p.name });
  await expect(row).toBeVisible({ timeout: 30_000 });
  await (await rowAction(row, 'Patient did not come')).click();
  await expect.poll(async () => (await getVisit(v.id)).status).toBe('NO_SHOW');

  // The dialog opens on the freed time, and the time is shown in the picker
  const d = dialog(page);
  await expect(d).toBeVisible();
  await expect(d.getByRole('group', { name: 'Day' })).toBeVisible();
  await expect(d.getByRole('button', { name: formatTime(first.isoString), exact: true })).toHaveAttribute('aria-pressed', 'true');
  await giveTo(page, 'Next In Line');
  const booked = await db.appointment.findFirst({ where: { bookedForName: 'Next In Line' } });
  expect(booked?.scheduledAt.toISOString()).toBe(first.isoString);
});

test('the Give slot button on a no-show row offers the same time again later', async ({ open }) => {
  const all = (await ok(null, 'GET', `/api/appointments?slots=true&type=OFFLINE&date=${clinicDate()}`)).slots;
  const first = all[all.length - 2];
  const p = await patient();
  await visit(p, { status: 'NO_SHOW', appointmentType: 'OFFLINE', scheduledAt: new Date(first.isoString) });
  const page = await open(await reception(), '/reception');
  await page.clock.setSystemTime(LATER_TODAY());

  const row = page.locator('tbody tr').filter({ hasText: p.name });
  await expect(row).toBeVisible({ timeout: 30_000 });
  await row.getByRole('button', { name: 'Give this time to someone else', exact: true }).click();
  await giveTo(page, 'Second In Line');
  const booked = await db.appointment.findFirst({ where: { bookedForName: 'Second In Line' } });
  expect(booked?.scheduledAt.toISOString()).toBe(first.isoString);
});
