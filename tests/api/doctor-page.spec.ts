import { expect, test } from '@playwright/test';
import { BASE, call, db, ok, otherDoctor, picture, PNG, refused, slot, newPhone } from '../lib';

const entry = (over: Record<string, unknown> = {}) => ({ kind: 'AWARD', title: 'Best doctor', ...over });
type Page = { entries: { id: string; title: string; link: string | null; imageId: string | null }[]; photoId: string | null; clinicPhotos: { id: string; caption: string | null }[] };

// Each test uses a doctor of its own, so they never see each other's entries.
test('add, change, remove an entry', async () => {
  const d = await otherDoctor();
  let page: Page = (await ok(d, 'POST', '/api/doctor/entries', entry())).page;
  const id = page.entries[0].id;
  page = (await ok(d, 'PATCH', `/api/doctor/entries/${id}`, entry({ title: 'Changed', link: 'example.com/a' }))).page;
  expect(page.entries).toMatchObject([{ id, title: 'Changed', link: 'https://example.com/a' }]);
  page = (await ok(d, 'PATCH', `/api/doctor/entries/${id}`, entry({ title: 'Again' }))).page;
  expect(page.entries[0].link, 'a link taken out is gone').toBeNull();
  expect((await ok(d, 'DELETE', `/api/doctor/entries/${id}`)).page.entries).toEqual([]);
  await refused(404, /not found/, d, 'DELETE', `/api/doctor/entries/${id}`);
  await refused(404, /not found/, d, 'PATCH', `/api/doctor/entries/${id}`, entry());
});

test('entries that cannot be saved', async () => {
  const d = await otherDoctor();
  for (const [over, message] of [
    [{ kind: 'NOPE' }, /what you are adding/],
    [{ title: ' ' }, /title/],
    [{ link: 'javascript:alert(1)' }, /web address/],
    [{ link: 'data:text/html,x' }, /web address/],
    [{ link: 'nothing' }, /web address/],
    [{ kind: 'ARTICLE' }, /Write the article/],
    [{ imageId: 'ghost' }, /no longer available/],
  ] as [Record<string, unknown>, RegExp][]) await refused(400, message, d, 'POST', '/api/doctor/entries', entry(over));
  expect((await ok(d, 'GET', '/api/doctor/page')).page.entries).toEqual([]);
});

test('one doctor cannot touch another doctor’s entries or pictures', async () => {
  const [a, b] = [await otherDoctor(), await otherDoctor()];
  const id = (await ok(a, 'POST', '/api/doctor/entries', entry())).page.entries[0].id;
  const image = (await ok(a, 'POST', '/api/doctor/images', picture('ENTRY'))).id;
  await refused(404, null, b, 'PATCH', `/api/doctor/entries/${id}`, entry({ title: 'Stolen' }));
  await refused(404, null, b, 'DELETE', `/api/doctor/entries/${id}`);
  await refused(400, /no longer available/, b, 'POST', '/api/doctor/entries', entry({ imageId: image }));
  await refused(404, null, b, 'PATCH', `/api/doctor/images/${image}`, { caption: 'x' });
  await ok(b, 'DELETE', `/api/doctor/images/${image}`);
  expect((await call(null, 'GET', `/api/images/${image}`)).status, 'still there').toBe(200);
});

test('a new profile photo replaces the old one; a removed one is gone', async () => {
  const d = await otherDoctor();
  const one = await ok(d, 'POST', '/api/doctor/images', picture('PROFILE'));
  const two = await ok(d, 'POST', '/api/doctor/images', picture('PROFILE'));
  expect(two.page.photoId).toBe(two.id);
  expect((await call(null, 'GET', `/api/images/${one.id}`)).status).toBe(404);
  const shown = await fetch(`${BASE}/api/images/${two.id}`);
  expect([shown.headers.get('content-type'), shown.headers.get('x-content-type-options')]).toEqual(['image/png', 'nosniff']);
  expect((await ok(d, 'DELETE', `/api/doctor/images/${two.id}`)).page.photoId).toBeNull();
});

test('an entry picture: swapped, taken out, and removed with the entry', async () => {
  const d = await otherDoctor();
  const [one, two] = [await ok(d, 'POST', '/api/doctor/images', picture('ENTRY')), await ok(d, 'POST', '/api/doctor/images', picture('ENTRY'))];
  const exists = async (id: string) => (await call(null, 'GET', `/api/images/${id}`)).status === 200;
  const id = (await ok(d, 'POST', '/api/doctor/entries', entry({ imageId: one.id }))).page.entries[0].id;
  await refused(400, /no longer available/, d, 'POST', '/api/doctor/entries', entry({ imageId: one.id })); // already used
  await ok(d, 'PATCH', `/api/doctor/entries/${id}`, entry({ imageId: one.id, title: 'Same picture' }));
  expect(await exists(one.id)).toBe(true);
  await ok(d, 'PATCH', `/api/doctor/entries/${id}`, entry({ imageId: two.id }));
  expect([await exists(one.id), await exists(two.id)]).toEqual([false, true]);
  await ok(d, 'DELETE', `/api/doctor/entries/${id}`);
  expect(await exists(two.id)).toBe(false);
});

test('files that are not pictures, are too big, or are one too many', async () => {
  const d = await otherDoctor();
  await refused(400, /JPG, PNG or WebP/, d, 'POST', '/api/doctor/images', picture('PROFILE', new TextEncoder().encode('<svg onload=alert(1)>'), 'a.png'));
  await refused(400, /JPG, PNG or WebP/, d, 'POST', '/api/doctor/images', picture('PROFILE', new Uint8Array(0)));
  await refused(413, /under 3 MB/, d, 'POST', '/api/doctor/images', picture('PROFILE', Buffer.concat([PNG, Buffer.alloc(3_100_000)])));
  await refused(400, /Choose a picture/, d, 'POST', '/api/doctor/images', picture('OTHER'));
  let page: Page | undefined;
  let refusedAt = 0;
  for (let i = 1; i <= 20 && !refusedAt; i++) {
    const r = await call(d, 'POST', '/api/doctor/images', picture('CLINIC'));
    if (r.status === 200) page = r.json.page;
    else refusedAt = i;
  }
  expect(refusedAt).toBe(page!.clinicPhotos.length + 1);
  const { id } = page!.clinicPhotos[0];
  await ok(d, 'PATCH', `/api/doctor/images/${id}`, { caption: ' Waiting room ' });
  const after: Page = (await ok(d, 'GET', '/api/doctor/page')).page;
  expect(after.clinicPhotos.find((p) => p.id === id)?.caption).toBe('Waiting room');
});

test('years of practice', async () => {
  const d = await otherDoctor();
  for (const practisingSince of [1900, new Date().getFullYear() + 1, 'long ago', 2008.5]) await refused(400, /year/, d, 'PATCH', '/api/doctor/page', { practisingSince });
  await ok(d, 'PATCH', '/api/doctor/page', { practisingSince: '2008', languages: 'Hindi', treats: 'Fever' });
  expect((await ok(d, 'GET', '/api/doctor/page')).page).toMatchObject({ practisingSince: 2008, languages: 'Hindi', treats: 'Fever' });
  await ok(d, 'PATCH', '/api/doctor/page', { practisingSince: '', languages: '', treats: '' });
  expect((await ok(d, 'GET', '/api/doctor/page')).page).toMatchObject({ practisingSince: null, languages: null, treats: null });
});

test('the phone assistant: look for a time, hold it, and be told when it is taken', async () => {
  const tool = async (name: string, args: unknown, number?: string) => {
    const r = await call(null, 'POST', '/api/voice/tools', { message: { type: 'tool-calls', call: { customer: { number } }, toolCalls: [{ id: 'c1', function: { name, arguments: args } }] } }, { 'x-vapi-secret': 'testvoice' });
    expect(r.status, r.text).toBe(200);
    return JSON.parse(r.json.results[0].result);
  };
  const scheduledAt = await slot();
  const number = await newPhone();
  const book = { patientName: 'Voice Caller', scheduledAt, appointmentType: 'OFFLINE', symptoms: 'Cough' };
  expect(await tool('bookConsultation', book, number)).toMatchObject({ success: true, confirmed: false });
  expect(await db.appointment.count({ where: { scheduledAt } }), 'not booked until paid').toBe(0);
  expect((await tool('bookConsultation', book, await newPhone())).error).toMatch(/Someone is paying/);
  expect((await tool('bookConsultation', { ...book, scheduledAt: 'tomorrow-ish' }, number)).success).toBe(false);
  expect((await tool('bookConsultation', { ...book, patientName: '' }, number)).success).toBe(false);
  expect((await tool('bookConsultation', { ...book, scheduledAt: await slot() }, '+14155550100')).success, 'a foreign number').toBe(false);
  expect((await tool('getAvailableSlots', { date: '2026-02-30' })).error).toMatch(/date/i);
  expect((await tool('somethingElse', {})).success).toBe(false);
});

test('earnings: only money that was really taken, on the day it was taken', async () => {
  const d = await otherDoctor();
  const p = await db.user.create({ data: { name: 'Earner', phoneNumber: await newPhone(), role: 'PATIENT' } });
  const make = (data: Record<string, unknown>) =>
    db.appointment.create({ data: { patientId: p.id, doctorId: d.doctorId!, appointmentType: 'OFFLINE', scheduledAt: new Date('2025-03-10T06:00:00Z'), status: 'COMPLETED', ...data } });
  await make({ feeAmount: 500, paymentMethod: 'CASH', paidAt: new Date('2025-03-31T18:29:00Z') }); // 11:59 pm on the 31st in India
  await make({ feeAmount: 300, paymentMethod: 'UPI', paidAt: new Date('2025-03-31T18:31:00Z') }); // already April
  await make({});
  await make({ status: 'CANCELLED' });
  const march = await ok(d, 'GET', '/api/doctor/earnings?month=2025-03');
  expect(march).toMatchObject({ total: 500, visits: 1, unpaid: 1, byDay: { '2025-03-31': 500 }, byMethod: { CASH: 500 } });
  expect(await ok(d, 'GET', '/api/doctor/earnings?month=2025-04')).toMatchObject({ total: 300, previous: 500, byDay: { '2025-04-01': 300 } });
  await refused(400, /month/, d, 'GET', '/api/doctor/earnings?month=2025-13');
});
