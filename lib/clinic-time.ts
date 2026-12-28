/** The clinic runs on India time, whatever timezone the server or browser is in. */
const OFFSET = '+05:30';
const TZ = 'Asia/Kolkata';

/** YYYY-MM-DD for an instant, in clinic time. */
export function clinicDate(d: Date | string = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
}

/** A real calendar day written as YYYY-MM-DD, so not 30 February. */
export function isDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '1900') return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === v;
}

export const isBirthDate = (v: unknown): v is string => isDate(v) && v <= clinicDate();

/** The instant of HH:MM on a clinic date. */
export function clinicInstant(date: string, hhmm = '00:00'): Date {
  return new Date(`${date}T${hhmm}:00.000${OFFSET}`);
}

export function clinicDayBounds(date: string) {
  const dayStart = clinicInstant(date);
  return { dayStart, dayEnd: new Date(dayStart.getTime() + 86_400_000 - 1) };
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday, for a YYYY-MM-DD date. */
export function dayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function formatTime(d: Date | string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(d));
}

/** Accepts an instant, or a plain YYYY-MM-DD. */
export function formatDate(
  d: Date | string,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
): string {
  const plain = typeof d === 'string' && d.length === 10;
  return new Intl.DateTimeFormat('en-GB', { timeZone: plain ? 'UTC' : TZ, ...opts }).format(
    new Date(plain ? `${d}T00:00:00Z` : d)
  );
}

/** Age on a given day, e.g. "55 y" or "8 m". */
export function ageFrom(dateOfBirth?: string | null, on: Date | string = new Date()): string | null {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null;
  const [y, m, d] = dateOfBirth.split('-').map(Number);
  const [ty, tm, td] = clinicDate(on).split('-').map(Number);
  const months = (ty - y) * 12 + (tm - m) - (td < d ? 1 : 0);
  if (months < 0) return null;
  return months < 24 ? `${months} m` : `${Math.floor(months / 12)} y`;
}
