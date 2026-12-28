/** Full refund when the patient cancels at least this many hours before the visit. */
export const REFUND_HOURS = 4;

export const refundable = (scheduledAt: string | Date) => +new Date(scheduledAt) - Date.now() >= REFUND_HOURS * 3_600_000;
