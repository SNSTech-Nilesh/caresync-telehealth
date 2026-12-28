import { expect, test } from '@playwright/test';
import { clinicDate } from '@/lib/clinic-time';
import { call, chemist, db, doctor, MEDICINE, newMedicine, ok, patient, prescription, refused, rxFor, stock, visit } from '../lib';

const year = new Date().getFullYear();
type Rx = Awaited<ReturnType<typeof rxFor>>;
const line = (rx: Rx, n = 0, quantity: unknown = 10) => ({ itemId: rx.items[n].id, medicineId: rx.items[n].match?.id, quantity });
const saleBody = (rx: Rx, lines: unknown[], over: Record<string, unknown> = {}) => ({ prescriptionId: rx.id, revision: rx.revision, seen: rx.seen, paymentMethod: 'CASH', lines, ...over });
const left = async (medicineId: string) => (await db.medicineBatch.findMany({ where: { medicineId }, orderBy: { batchNo: 'asc' } })).map((b) => b.quantity);
async function ready(over: Record<string, unknown> = {}) {
  const name = await newMedicine();
  const medicine = await stock(name, over);
  const { id, visit } = await prescription(await patient(), [{ ...MEDICINE, name }]);
  return { name, medicine, id, visit, rx: await rxFor(id) };
}

test('give everything: bill, stock and state all agree', async () => {
  const { medicine, id, rx } = await ready();
  expect(rx).toMatchObject({ state: 'WAITING', seen: 0, closed: false });
  const { bill } = await ok(await chemist(), 'POST', '/api/chemist/sales', saleBody(rx, [line(rx)]));
  expect(bill.total).toBe(5000); // ₹50 for 10
  expect(await left(medicine.id)).toEqual([40]);
  expect(await rxFor(id)).toMatchObject({ state: 'DONE', seen: 1, items: [{ given: 10 }], bills: [{ id: bill.id }] });
  expect((await call(await chemist(), 'GET', `/api/chemist/sales/${bill.id}/pdf`)).text.slice(0, 5)).toBe('%PDF-');
});

test('give one of two, then the other', async () => {
  const [a, b] = [await newMedicine(), await newMedicine()];
  await stock(a);
  await stock(b);
  const { id } = await prescription(await patient(), [{ ...MEDICINE, name: a }, { ...MEDICINE, name: b }]);
  let rx = await rxFor(id);
  await ok(await chemist(), 'POST', '/api/chemist/sales', saleBody(rx, [line(rx, 0)]));
  rx = await rxFor(id);
  expect(rx).toMatchObject({ state: 'PARTLY', items: [{ given: 10 }, { given: 0 }] });
  await ok(await chemist(), 'POST', '/api/chemist/sales', saleBody(rx, [line(rx, 1)]));
  expect((await rxFor(id)).state).toBe('DONE');
});

test('the same medicine on two lines is counted line by line', async () => {
  const name = await newMedicine();
  await stock(name);
  // Two a day for 5 days, then one a day for 5 days.
  const { id } = await prescription(await patient(), [{ ...MEDICINE, name }, { ...MEDICINE, name, frequency: '0-0-1' }]);
  let rx = await rxFor(id);
  await ok(await chemist(), 'POST', '/api/chemist/sales', saleBody(rx, [line(rx, 0, 10)]));
  rx = await rxFor(id);
  expect(rx.items.map((i: { given: number }) => i.given)).toEqual([10, 0]);
  expect(rx.state).toBe('PARTLY');
  await ok(await chemist(), 'POST', '/api/chemist/sales', saleBody(rx, [line(rx, 1, 5)]));
  rx = await rxFor(id);
  expect(rx.items.map((i: { given: number }) => i.given)).toEqual([10, 5]);
  expect(rx.state).toBe('DONE');
});

test('cancel a bill: stock back, prescription waiting again, and only once', async () => {
  const { medicine, id, rx } = await ready();
  const c = await chemist();
  const { bill } = await ok(c, 'POST', '/api/chemist/sales', saleBody(rx, [line(rx)]));
  const all = await Promise.all([1, 2, 3].map(() => call(c, 'DELETE', `/api/chemist/sales/${bill.id}`)));
  expect(all.map((r) => r.status).sort()).toEqual([200, 404, 404]);
  expect(await left(medicine.id)).toEqual([50]);
  const now = await rxFor(id);
  expect(now).toMatchObject({ state: 'WAITING', seen: 0, items: [{ given: 0 }] });
  expect(now.bills[0].cancelledAt).toBeTruthy();
  await ok(c, 'POST', '/api/chemist/sales', saleBody(now, [line(now)]));
  expect(await left(medicine.id)).toEqual([40]);
});

test('pay pressed five times at once: one bill', async () => {
  const { medicine, rx } = await ready();
  const c = await chemist();
  const all = await Promise.all(Array.from({ length: 5 }, () => call(c, 'POST', '/api/chemist/sales', saleBody(rx, [line(rx)]))));
  expect(all.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
  expect(await left(medicine.id)).toEqual([40]);
});

test('the last strip wanted by two patients goes to one of them', async () => {
  const name = await newMedicine();
  const medicine = await stock(name, { packs: 1 });
  const c = await chemist();
  const both = await Promise.all([1, 2].map(async () => rxFor((await prescription(await patient(), [{ ...MEDICINE, name }])).id)));
  const all = await Promise.all(both.map((rx) => call(c, 'POST', '/api/chemist/sales', saleBody(rx, [line(rx)]))));
  expect(all.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(all.find((r) => r.status === 409)!.json.error).toMatch(/not enough/);
  expect(await left(medicine.id)).toEqual([0]);
});

test('the doctor changes the prescription while the chemist is counting', async () => {
  const { medicine, id, visit, rx } = await ready();
  await ok(await doctor(), 'PUT', `/api/appointments/${visit.id}/prescription`, { items: [{ ...MEDICINE, name: medicine.name, duration: '3 days' }], issue: true });
  await refused(409, /doctor changed/, await chemist(), 'POST', '/api/chemist/sales', saleBody(rx, [line(rx)]));
  const now = await rxFor(id);
  expect(now.revision).toBe(1);
  await refused(409, /no longer exists/, await chemist(), 'POST', '/api/chemist/sales', saleBody(now, [line(rx)]));
  await ok(await chemist(), 'POST', '/api/chemist/sales', saleBody(now, [line(now, 0, 6)]));
  expect(await left(medicine.id)).toEqual([44]);
});

test('sales that make no sense are refused and take nothing from stock', async () => {
  const { medicine, rx } = await ready();
  const c = await chemist();
  const l = line(rx);
  for (const [body, message] of [
    [saleBody(rx, []), /Tick at least one/],
    [saleBody(rx, [l], { paymentMethod: 'CREDIT' }), /how it was paid/],
    [saleBody(rx, [l], { paymentMethod: undefined }), /how it was paid/],
    [saleBody(rx, [l, l]), /listed twice/],
    [saleBody(rx, [{ ...l, quantity: 0 }]), /quantity/],
    [saleBody(rx, [{ ...l, quantity: -5 }]), /quantity/],
    [saleBody(rx, [{ ...l, quantity: 1.5 }]), /quantity/],
    [saleBody(rx, [{ ...l, quantity: 'ten' }]), /quantity/],
    [saleBody(rx, [{ ...l, quantity: 51 }]), /not enough/],
    [saleBody(rx, [{ ...l, quantity: 999_999 }]), /quantity/],
    [saleBody(rx, [{ ...l, medicineId: 'ghost' }]), /no longer exists/],
    [saleBody(rx, [{ ...l, itemId: 'ghost' }]), /no longer exists/],
    [saleBody(rx, [l], { prescriptionId: 'ghost' }), /not found/],
    [saleBody(rx, [l], { seen: 3 }), /just given/],
    [saleBody(rx, [null]), /./],
  ] as [unknown, RegExp][]) {
    const r = await call(c, 'POST', '/api/chemist/sales', body);
    expect([400, 404, 409], r.text).toContain(r.status);
    expect(r.json.error).toMatch(message);
  }
  expect(await left(medicine.id)).toEqual([50]);
});

test('earliest expiry goes first, expired stock is never given', async () => {
  const name = await newMedicine();
  await stock(name, { batchNo: 'LATE', expiry: `${year + 3}-01`, packPrice: 100 });
  const medicine = await stock(name, { batchNo: 'EARLY', expiry: `${year + 1}-01`, packs: 1, packPrice: 50 });
  await db.medicineBatch.create({ data: { medicineId: medicine.id, batchNo: 'OLD', expiry: '2020-01', unitsPerPack: 10, packPrice: 1, quantity: 100 } });
  const rx = await rxFor((await prescription(await patient(), [{ ...MEDICINE, name }])).id);
  const { bill } = await ok(await chemist(), 'POST', '/api/chemist/sales', saleBody(rx, [line(rx, 0, 15)]));
  expect(bill.items.map((i: { batchNo: string; quantity: number }) => [i.batchNo, i.quantity])).toEqual([['EARLY', 10], ['LATE', 5]]);
  expect(bill.total).toBe(5000 + 5000);
  expect(await left(medicine.id)).toEqual([0, 45, 100]); // EARLY, LATE, OLD
});

test('an extra medicine not on the prescription, and a different one in place of the prescribed', async () => {
  const [{ rx, id }, other, extra] = [await ready(), await stock(await newMedicine()), await stock(await newMedicine(), { form: 'BOTTLE', unitsPerPack: 1 })];
  const { bill } = await ok(await chemist(), 'POST', '/api/chemist/sales', saleBody(rx, [{ ...line(rx), medicineId: other.id }, { itemId: null, medicineId: extra.id, quantity: 1 }]));
  expect(bill.items.map((i: { name: string }) => i.name).sort()).toEqual([other.name, extra.name].sort());
  const now = await rxFor(id);
  expect(now, 'the substitute counts for the prescribed line').toMatchObject({ state: 'DONE', items: [{ given: 10 }] });
});

test('close, reopen, close again, then the doctor sends a new version', async () => {
  const { id, visit, name } = await ready();
  const c = await chemist();
  const close = (closed: boolean) => ok(c, 'POST', `/api/chemist/prescriptions/${id}/close`, { closed });
  await close(true);
  expect(await rxFor(id)).toMatchObject({ closed: true, state: 'DONE' });
  await close(false);
  await close(false);
  expect(await rxFor(id)).toMatchObject({ closed: false, state: 'WAITING' });
  await Promise.all([close(true), close(true)]);
  await ok(await doctor(), 'PUT', `/api/appointments/${visit.id}/prescription`, { items: [{ ...MEDICINE, name }], issue: true });
  expect(await rxFor(id), 'a new version has to be looked at again').toMatchObject({ closed: false, state: 'WAITING' });
});

test('add the same batch twice: counted together; with a different price: refused', async () => {
  const name = await newMedicine();
  const m = await stock(name);
  await stock(name, { batchNo: ' b1 ' });
  expect(await left(m.id)).toEqual([100]);
  const c = await chemist();
  const base = { name, form: 'TABLET', batchNo: 'B1', expiry: `${year + 2}-06`, packs: 1, unitsPerPack: 10, packPrice: 50, lowAt: 5 };
  for (const change of [{ packPrice: 60 }, { unitsPerPack: 15 }, { expiry: `${year + 2}-07` }]) {
    await refused(400, /already in stock with a different/, c, 'POST', '/api/chemist/stock', { ...base, ...change });
  }
  expect(await left(m.id)).toEqual([100]);
  // The same medicine typed another way is not a second medicine.
  await ok(c, 'POST', '/api/chemist/stock', { ...base, name: name.toUpperCase().replace('TAB.', 'Tablet').replace('5 MG', '5mg'), batchNo: 'B2' });
  expect(await left(m.id)).toEqual([100, 10]);
});

test('a new medicine added four times at once becomes one medicine', async () => {
  const name = await newMedicine();
  const c = await chemist();
  const body = { name, form: 'TABLET', batchNo: 'B1', expiry: `${year + 2}-06`, packs: 1, unitsPerPack: 10, packPrice: 50, lowAt: 5 };
  const all = await Promise.all([1, 2, 3, 4].map(() => call(c, 'POST', '/api/chemist/stock', body)));
  expect(all.map((r) => r.status)).toEqual([200, 200, 200, 200]);
  const found = await db.medicine.findMany({ where: { name }, include: { batches: true } });
  expect(found).toHaveLength(1);
  expect(found[0].batches.map((b) => b.quantity)).toEqual([40]);
});

test('stock that makes no sense is refused', async () => {
  const c = await chemist();
  const base = { name: await newMedicine(), form: 'TABLET', batchNo: 'B1', expiry: `${year + 2}-06`, packs: 1, unitsPerPack: 10, packPrice: 50, lowAt: 5 };
  for (const [change, message] of [
    [{ name: ' ' }, /name/], [{ form: 'PILL' }, /type/], [{ form: 'constructor' }, /type/], [{ batchNo: '' }, /batch/],
    [{ expiry: '2020-01' }, /expired/], [{ expiry: `${year + 1}-13` }, /expiry/], [{ expiry: '' }, /expiry/],
    [{ packs: 0 }, /packs/], [{ packs: -1 }, /packs/], [{ packs: 1.5 }, /packs/], [{ packs: '' }, /packs/],
    [{ unitsPerPack: 0 }, /pack/], [{ packPrice: 0 }, /MRP/], [{ packPrice: -5 }, /MRP/], [{ packPrice: 'free' }, /MRP/], [{ packPrice: '1.2.3' }, /MRP/],
    [{ lowAt: -1 }, /low stock/],
  ] as [Record<string, unknown>, RegExp][]) {
    await refused(400, message, c, 'POST', '/api/chemist/stock', { ...base, ...change });
  }
  expect(await db.medicine.count({ where: { name: base.name } })).toBe(0);
});

test('counting the shelf while a sale is made does not undo the sale', async () => {
  const { medicine, rx } = await ready();
  const c = await chemist();
  const batch = medicine.batches[0].id;
  await ok(c, 'POST', '/api/chemist/sales', saleBody(rx, [line(rx)]));
  await refused(409, /changed while you were counting/, c, 'PATCH', `/api/chemist/stock/batches/${batch}`, { quantity: 48, was: 50 });
  await ok(c, 'PATCH', `/api/chemist/stock/batches/${batch}`, { quantity: 38, was: 40 });
  await ok(c, 'PATCH', `/api/chemist/stock/batches/${batch}`, { quantity: 0, was: 38 });
  for (const quantity of [-1, 1.5, '', null, 'x']) await refused(400, /quantity/, c, 'PATCH', `/api/chemist/stock/batches/${batch}`, { quantity, was: 0 });
  expect(await left(medicine.id)).toEqual([0]);
});

test('one patient’s bills are never shown under a family member', async () => {
  const p = await patient();
  const name = await newMedicine();
  await stock(name);
  const mine = await rxFor((await prescription(p, [{ ...MEDICINE, name }])).id);
  await ok(await chemist(), 'POST', '/api/chemist/sales', saleBody(mine, [line(mine)]));
  const child = await rxFor((await prescription(p, [{ ...MEDICINE, name }], { bookedForName: 'Small Child', relation: 'Child' })).id);
  expect(child.bills).toEqual([]);
});

test('lists: today, search by number, and prescriptions without medicines stay out', async () => {
  const c = await chemist();
  const p = await patient();
  const { id, number } = await prescription(p, [MEDICINE]);
  const advice = await visit(p, { status: 'CHECKED_IN', tokenNumber: 915 });
  const { prescription: only } = await ok(await doctor(), 'PUT', `/api/appointments/${advice.id}/prescription`, { advice: 'Rest', items: [], issue: true });
  const today = (await ok(c, 'GET', `/api/chemist/prescriptions?date=${clinicDate()}`)).prescriptions;
  expect(today.some((r: { id: string }) => r.id === id)).toBe(true);
  expect(today.some((r: { id: string }) => r.id === only.id)).toBe(false);
  for (const q of [`RX-${String(number).padStart(5, '0')}`, String(number), p.name]) {
    const { prescriptions } = await ok(c, 'GET', `/api/chemist/prescriptions?q=${encodeURIComponent(q)}`);
    expect(prescriptions.some((r: { id: string }) => r.id === id), q).toBe(true);
  }
});
