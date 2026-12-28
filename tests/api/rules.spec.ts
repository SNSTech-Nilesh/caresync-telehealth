import { expect, test } from '@playwright/test';
import { toIndianE164 } from '@/lib/auth/phone';
import { allocate, courseCount, medicineKey, money } from '@/lib/chemist/medicine';
import { addDays, ageFrom, clinicDate, clinicDayBounds, isDate } from '@/lib/clinic-time';
import { refundable } from '@/lib/payments/rules';
import { parseDoses } from '@/lib/prescription/frequency';

test('the clinic’s day starts and ends at midnight in India', () => {
  expect(clinicDate('2026-12-31T18:29:59Z')).toBe('2026-12-31');
  expect(clinicDate('2026-12-31T18:30:00Z')).toBe('2027-01-01');
  const { dayStart, dayEnd } = clinicDayBounds('2026-03-01');
  expect([dayStart.toISOString(), dayEnd.toISOString()]).toEqual(['2026-02-28T18:30:00.000Z', '2026-03-01T18:29:59.999Z']);
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
});

test('only real calendar days count as dates', () => {
  for (const good of ['2026-01-31', '2028-02-29']) expect(isDate(good), good).toBe(true);
  for (const bad of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-00-10', '26-01-01', '', 'x', null, undefined, 20260101]) expect(isDate(bad), String(bad)).toBe(false);
});

test('ages', () => {
  expect(ageFrom('1990-06-15', '2026-06-14T12:00:00Z')).toBe('35 y');
  expect(ageFrom('1990-06-15', '2026-06-15T12:00:00Z')).toBe('36 y');
  expect(ageFrom('2026-01-31', '2026-02-28T12:00:00Z')).toBe('0 m');
  expect(ageFrom('2030-01-01', '2026-01-01T12:00:00Z')).toBeNull();
  expect(ageFrom('')).toBeNull();
});

test('phone numbers', () => {
  for (const good of ['9876543210', '09876543210', '+919876543210', '919876543210', ' 98765 43210 ', '98765-43210']) expect(toIndianE164(good), good).toBe('+919876543210');
  for (const bad of ['', '987654321', '98765432100', '0123456789', '5876543210', '+14155551234', '+449876543210', '+91', 'abc']) expect(toIndianE164(bad), bad).toBeNull();
});

test('medicine names: spelling does not matter, strength does', () => {
  const same = medicineKey('Tab. Amlodipine 2.5 mg');
  for (const n of ['tab amlodipine 2.5mg', 'Tablet  Amlodipine 2.5 MG', 'TAB. AMLODIPINE 2.5 mg.']) expect(medicineKey(n), n).toBe(same);
  for (const n of ['Tab. Amlodipine 25 mg', 'Tab. Amlodipine 5 mg', 'Cap. Amlodipine 2.5 mg', 'Tab. Amlodipine']) expect(medicineKey(n), n).not.toBe(same);
});

test('doses and course counts', () => {
  expect(parseDoses('1-0-1')).toEqual(['1', '0', '1']);
  expect(parseDoses('½-0-1½')).toEqual(['½', '0', '1½']);
  for (const f of ['SOS', '1-1', '1-0-1-1', '', 'a-b-c']) expect(parseDoses(f), f).toBeNull();
  expect(courseCount('1-0-1', '5 days')).toBe(10);
  expect(courseCount('½-0-½', '3 days')).toBe(3);
  expect(courseCount('0-0-1', '2 weeks')).toBe(14);
  expect(courseCount('1-0-1', 'till finished')).toBeNull();
  expect(courseCount('SOS', '5 days')).toBeNull();
  expect(courseCount('0-0-0', '5 days')).toBeNull();
});

test('stock is split over batches and never over-sold', () => {
  const b = (batchNo: string, expiry: string, quantity: number) => ({ id: batchNo, batchNo, expiry, quantity, unitsPerPack: 10, packPrice: 1000 });
  const shelf = () => [b('C', '2030-05', 5), b('A', '2030-01', 5), b('X', '2020-01', 99)];
  expect(allocate(shelf(), 7, '2026-01')!.map((p) => [p.batch.batchNo, p.quantity, p.amount])).toEqual([['A', 5, 500], ['C', 2, 200]]);
  expect(allocate(shelf(), 11, '2026-01')).toBeNull();
  expect(allocate([], 1, '2026-01')).toBeNull();
  expect(money(123456)).toBe('₹1,234.56');
});

test('refunds stop exactly four hours before', () => {
  const at = (minutes: number) => new Date(Date.now() + minutes * 60_000);
  expect(refundable(at(241))).toBe(true);
  expect(refundable(at(239))).toBe(false);
  expect(refundable(at(-1))).toBe(false);
});
