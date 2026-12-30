import { ApiError } from '@/lib/auth/session';

/** Rupees typed on a form become paise for storage. Blank means no price. */
export function parseRupees(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) throw new ApiError('Enter the price in rupees, as a number.');
  return Math.round(n * 100);
}

/** Hours from sample to report. Blank means no promise. */
export function parseHours(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 24 * 60) throw new ApiError('Enter the hours as a whole number, 1 or more.');
  return n;
}
