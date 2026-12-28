import { expect, test } from '@playwright/test';
import { call, db, doctor, getVisit, MEDICINE, ok, patient, prescription, reception, refused, visit } from '../lib';

const put = async (id: string, body: unknown) => call(await doctor(), 'PUT', `/api/appointments/${id}/prescription`, body);

test('draft, change the draft, send: only the last version counts and the number never changes', async () => {
  const v = await visit(await patient(), { status: 'CHECKED_IN', tokenNumber: 910 });
  const one = (await put(v.id, { diagnosis: 'First', items: [MEDICINE, { ...MEDICINE, name: 'Second' }] })).json.prescription;
  const two = (await put(v.id, { diagnosis: 'Later', items: [MEDICINE] })).json.prescription;
  expect(two.number).toBe(one.number);
  expect((await getVisit(v.id)).status, 'a draft does not finish the visit').toBe('CHECKED_IN');
  await put(v.id, { diagnosis: 'Final', items: [{ ...MEDICINE, name: 'Third' }], issue: true });
  const done = await getVisit(v.id);
  expect(done).toMatchObject({ status: 'COMPLETED', prescription: { status: 'ISSUED', revision: 0, diagnosis: 'Final', number: one.number } });
  expect(done.prescription!.items.map((i) => i.name)).toEqual(['Third']);
});

test('sent, then changed: a new version, and it cannot go back to a draft', async () => {
  const rx = await prescription(await patient(), [MEDICINE]);
  const back = await put(rx.visit.id, { items: [] });
  expect(back.status).toBe(400);
  expect(back.json.error).toMatch(/already sent/);
  await put(rx.visit.id, { items: [{ ...MEDICINE, name: 'New one' }], issue: true });
  const now = await getVisit(rx.visit.id);
  expect(now.prescription).toMatchObject({ revision: 1, number: rx.number });
  expect(now.prescription!.items.map((i) => i.name)).toEqual(['New one']);
});

test('nothing to send, or a medicine without a dose, is refused and nothing is saved', async () => {
  const v = await visit(await patient(), { status: 'CHECKED_IN', tokenNumber: 911 });
  for (const body of [
    { items: [] },
    { items: [{ ...MEDICINE, name: '  ' }] },
    { items: [{ ...MEDICINE, frequency: '0-0-0' }] },
    { items: [{ ...MEDICINE, frequency: '' }] },
    { items: [MEDICINE], followUpDate: 'soon' },
    { items: [MEDICINE], followUpDate: '2026-13-01' },
    { items: [MEDICINE], followUpDate: '2026-02-30' },
  ]) {
    const r = await put(v.id, { ...body, issue: true });
    expect(r.status, JSON.stringify(body)).toBe(400);
  }
  expect(await getVisit(v.id)).toMatchObject({ status: 'CHECKED_IN', prescription: null });
  expect((await put(v.id, { advice: 'Rest', items: [], issue: true })).status, 'advice alone is enough').toBe(200);
});

test('cancelled and missed visits cannot get a prescription, a note or a call summary', async () => {
  for (const status of ['CANCELLED', 'NO_SHOW']) {
    const v = await visit(await patient(), { status });
    expect((await put(v.id, { items: [MEDICINE], issue: true })).status).toBe(400);
    expect((await put(v.id, { items: [MEDICINE] })).status).toBe(400);
    await refused(400, /./, await doctor(), 'PATCH', `/api/appointments/${v.id}`, { doctorNotes: 'x' });
    await refused(400, /cancelled or missed/, await doctor(), 'POST', `/api/appointments/${v.id}/summarize-meet`, { transcript: 'Doctor: hello', saveAndComplete: true });
    expect(await getVisit(v.id)).toMatchObject({ status, prescription: null, doctorNotes: null });
  }
});

test('reception cancels while the doctor presses send: never both', async () => {
  for (let i = 0; i < 6; i++) {
    const v = await visit(await patient());
    const [sent, cancelled] = await Promise.all([
      put(v.id, { items: [MEDICINE], issue: true }),
      call(await reception(), 'PATCH', `/api/appointments/${v.id}`, { status: 'CANCELLED' }),
    ]);
    expect([sent.status, cancelled.status].filter((s) => s === 200)).toHaveLength(1);
    expect(sent.status).toBeLessThan(500);
    const now = await getVisit(v.id);
    expect(now.status === 'COMPLETED' ? now.prescription?.status : now.prescription).toBe(now.status === 'COMPLETED' ? 'ISSUED' : null);
  }
});

test('save pressed four times at once makes one prescription', async () => {
  const v = await visit(await patient(), { status: 'CHECKED_IN', tokenNumber: 912 });
  const all = await Promise.all([1, 2, 3, 4].map((n) => put(v.id, { diagnosis: String(n), items: [MEDICINE] })));
  expect(all.map((r) => r.status)).toEqual([200, 200, 200, 200]);
  expect(await db.prescription.count({ where: { appointmentId: v.id } })).toBe(1);
  expect((await getVisit(v.id)).prescription!.items).toHaveLength(1);
});

test('family members share a number but not a history', async () => {
  const p = await patient();
  await prescription(p, [{ ...MEDICINE, name: 'Mine' }]);
  const child = await prescription(p, [{ ...MEDICINE, name: 'For the child' }], { bookedForName: 'Child One', relation: 'Child' });
  const again = await visit(p, { bookedForName: 'Child One', relation: 'Child' });
  const { history } = await ok(await doctor(), 'GET', `/api/appointments/${again.id}`);
  expect(history.map((h: { id: string }) => h.id)).toEqual([child.visit.id]);
  const record = await ok(await doctor(), 'GET', `/api/patients/${p.id}`);
  expect(record.visits).toHaveLength(3);
});

test('finish without a prescription, then write one after all', async () => {
  const v = await visit(await patient(), { status: 'CHECKED_IN', tokenNumber: 913 });
  await ok(await doctor(), 'PATCH', `/api/appointments/${v.id}`, { status: 'COMPLETED', doctorNotes: 'Fine' });
  await refused(400, /already finished/, await doctor(), 'PATCH', `/api/appointments/${v.id}`, { status: 'NO_SHOW' });
  expect((await put(v.id, { items: [MEDICINE], issue: true })).status).toBe(200);
  expect(await getVisit(v.id)).toMatchObject({ doctorNotes: 'Fine', prescription: { status: 'ISSUED' } });
});

test('PDFs open for the right people, drafts only for the doctor', async () => {
  const p = await patient();
  const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 914 });
  const { prescription: rx } = (await put(v.id, { diagnosis: 'x', items: [{ ...MEDICINE, name: 'दवा ₹ “quotes” 💊 '.repeat(6) }], advice: 'line\n'.repeat(80) })).json;
  const pdf = (who: typeof p) => call(who, 'GET', `/api/prescriptions/${rx.id}/pdf`);
  expect((await pdf(p)).status).toBe(404);
  expect((await pdf(await reception())).status).toBe(404);
  await refused(404, null, await reception(), 'POST', `/api/prescriptions/${rx.id}/printed`, {});
  expect((await pdf(await doctor())).text.slice(0, 5)).toBe('%PDF-');
  await put(v.id, { items: [MEDICINE], issue: true });
  for (const who of [p, await reception(), await doctor()]) {
    const r = await pdf(who);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toContain('no-store');
  }
});
