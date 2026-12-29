import { expect, test } from '@playwright/test';
import { clinicDate } from '@/lib/clinic-time';
import { db, doctor, getVisit, ok, patient, reception, visit } from '../lib';

const freeSlots = async (date: string) =>
  (await ok(null, 'GET', `/api/appointments?slots=true&type=OFFLINE&date=${date}`)).slots as { isoString: string; available: boolean; time: string }[];

test('a no-show frees its slot, and someone else can then book that same time', async () => {
  const d = await doctor();
  const today = clinicDate();
  const first = (await freeSlots(today))[0];
  const p = await patient();
  const v = await visit(p, { status: 'SCHEDULED', appointmentType: 'OFFLINE', scheduledAt: new Date(first.isoString) });

  expect((await freeSlots(today)).find((s) => s.isoString === first.isoString)?.available).toBe(false);
  await ok(await reception(), 'PATCH', `/api/appointments/${v.id}`, { status: 'NO_SHOW' });
  expect(await getVisit(v.id)).toMatchObject({ status: 'NO_SHOW' });
  expect((await freeSlots(today)).find((s) => s.isoString === first.isoString)?.available, 'slot after no-show').toBe(true);

  const other = await patient();
  const r = await call2(other.id, first.isoString);
  expect(r.status, JSON.stringify(r.json)).toBe(200);
  void d;
});

async function call2(patientId: string, scheduledAt: string) {
  const who = await reception();
  const { call } = await import('../lib');
  return call(who, 'POST', '/api/appointments', {
    patientPhone: (await db.user.findUniqueOrThrow({ where: { id: patientId } })).phoneNumber.replace('+91', ''),
    patientName: 'Next Person',
    appointmentType: 'OFFLINE',
    scheduledAt,
    chiefComplaint: 'Fever',
  });
}
