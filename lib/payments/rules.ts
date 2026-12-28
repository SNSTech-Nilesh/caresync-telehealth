/** Full refund when the patient cancels at least this many hours before the visit. */
export const REFUND_HOURS = 4;

export const refundable = (scheduledAt: string | Date) => +new Date(scheduledAt) - Date.now() >= REFUND_HOURS * 3_600_000;

/** A typed amount in whole rupees, or null when it is blank or not an amount. */
export function wholeRupees(v: unknown): number | null {
  if (typeof v !== 'number' && (typeof v !== 'string' || !v.trim())) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 1_000_000 ? n : null;
}
