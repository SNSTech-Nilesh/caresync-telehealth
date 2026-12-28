import { parseDoses } from '@/lib/prescription/frequency';

export const FORMS = {
  TABLET: ['Tablet', 'tablet'],
  CAPSULE: ['Capsule', 'capsule'],
  BOTTLE: ['Bottle', 'bottle'],
  TUBE: ['Tube', 'tube'],
  SACHET: ['Sachet', 'sachet'],
  INJECTION: ['Injection', 'vial'],
  OTHER: ['Other', 'unit'],
} as const;
export type Form = keyof typeof FORMS;

export const countOf = (n: number, form: string) => {
  const word = FORMS[form as Form]?.[1] ?? 'unit';
  return `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;
};

/** Paise to rupees: ₹12, ₹12.50 */
export const money = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** 2027-08 → 08/2027 */
export const expiryText = (e: string) => e.split('-').reverse().join('/');

/**
 * Same medicine typed slightly differently ("Tab Amlodipine 5mg", "Tab. Amlodipine 5 mg").
 * Only case, spacing and punctuation are ignored. A decimal point stays, so 2.5 mg never equals 25 mg,
 * and anything less than a full match is left for the chemist to choose.
 */
export function medicineKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/^\s*(tablets?|tab)\b/, 'tab')
    .replace(/^\s*(capsules?|cap)\b/, 'cap')
    .replace(/^\s*(syrup|syp|syr)\b/, 'syp')
    .replace(/^\s*(injection|inj)\b/, 'inj')
    .replace(/(\d)\s*\.\s*(\d)/g, '$1_$2')
    .replace(/(\d)\s*([/+-])\s*(\d)/g, '$1$2$3')
    .replace(/[^\p{L}\p{M}\p{N}_/+%-]/gu, '')
    .replace(/(^|\D)-|-(?=\D|$)/g, '$1');
}

/** Tablets for the full course, e.g. 1-0-1 for 5 days = 10. Null when the prescription does not say. */
export function courseCount(frequency: string, duration: string | null): number | null {
  const doses = parseDoses(frequency);
  const time = duration?.match(/^\s*(\d{1,3})\s*(day|week|month)s?\s*$/i);
  if (!doses || !time) return null;
  const perDay = doses.reduce((sum, d) => sum + (d.endsWith('½') ? Number(d.slice(0, -1) || 0) + 0.5 : Number(d)), 0);
  const days = Number(time[1]) * { day: 1, week: 7, month: 30 }[time[2].toLowerCase() as 'day' | 'week' | 'month'];
  return Math.ceil(perDay * days) || null;
}

export interface Batch {
  id: string;
  batchNo: string;
  expiry: string;
  unitsPerPack: number;
  packPrice: number;
  quantity: number;
}

/** Splits a quantity over usable batches, earliest expiry first. Null when there is not enough. Used by the counter and the bill. */
export function allocate(batches: Batch[], quantity: number, month: string) {
  const parts: { batch: Batch; quantity: number; amount: number }[] = [];
  let left = quantity;
  for (const batch of usable(batches, month)) {
    if (!left) break;
    const n = Math.min(left, batch.quantity);
    parts.push({ batch, quantity: n, amount: Math.round((batch.packPrice * n) / batch.unitsPerPack) });
    left -= n;
  }
  return left ? null : parts;
}

export const usable = (batches: Batch[], month: string) =>
  batches
    .filter((b) => b.quantity > 0 && b.expiry >= month)
    .sort((a, b) => a.expiry.localeCompare(b.expiry) || a.batchNo.localeCompare(b.batchNo));

export const inStock = (batches: Batch[], month: string) => usable(batches, month).reduce((n, b) => n + b.quantity, 0);
