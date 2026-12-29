/** A booked visit can be moved or switched until this many hours before its time. */
export const CHANGE_HOURS = 2;

/** True while a visit can still be changed. Used by the server and the screens. */
export function changeOpen(scheduledAt: string | Date, now = Date.now()) {
  return +new Date(scheduledAt) - now >= CHANGE_HOURS * 3_600_000;
}
