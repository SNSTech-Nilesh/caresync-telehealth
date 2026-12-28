import type { Prisma } from '@prisma/client';
import { clinicDate } from '@/lib/clinic-time';
import { courseCount } from '@/lib/chemist/medicine';
import { ApiError } from '@/lib/auth/session';
import type { RxState } from '@/lib/chemist/types';

/** What the chemist may know about a prescription. Nothing clinical is ever selected. */
export const RX_SELECT = {
  id: true,
  number: true,
  revision: true,
  issuedAt: true,
  patientId: true,
  patient: { select: { name: true, phoneNumber: true } },
  appointment: { select: { bookedForName: true, dateOfBirth: true, gender: true } },
  doctor: { select: { fullName: true } },
  closure: { select: { revision: true } },
  items: { orderBy: { position: 'asc' } },
  sales: { where: { cancelledAt: null }, select: { items: { select: { prescribedName: true, quantity: true } } } },
} satisfies Prisma.PrescriptionSelect;

type Rx = Prisma.PrescriptionGetPayload<{ select: typeof RX_SELECT }>;

export const thisMonth = () => clinicDate().slice(0, 7);
export const patientNameOf = (rx: Rx) => rx.appointment.bookedForName || rx.patient.name;
export const isClosed = (rx: Rx) => rx.closure?.revision === rx.revision;

/**
 * Units given so far for each line. Bills are kept by medicine name, so when one medicine is on several lines
 * (a dose that is stepped down, for example) the earlier lines are filled first.
 */
export function givenOf(rx: Rx): Map<string, number> {
  const left = new Map<string, number>();
  for (const i of rx.sales.flatMap((s) => s.items)) left.set(i.prescribedName, (left.get(i.prescribedName) ?? 0) + i.quantity);
  const given = new Map<string, number>();
  rx.items.forEach((item, n) => {
    const total = left.get(item.name) ?? 0;
    const more = rx.items.slice(n + 1).some((i) => i.name === item.name);
    const here = more ? Math.min(total, courseCount(item.frequency, item.duration ?? '') ?? total) : total;
    given.set(item.id, here);
    left.set(item.name, total - here);
  });
  return given;
}

export function stateOf(rx: Rx): RxState {
  const given = givenOf(rx);
  if (isClosed(rx) || rx.items.every((i) => given.get(i.id))) return 'DONE';
  return rx.items.some((i) => given.get(i.id)) ? 'PARTLY' : 'WAITING';
}

export function wholeNumber(v: unknown, label: string, min = 1, max = 100_000): number {
  const n = typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new ApiError(`Enter ${label} as a whole number${min > 0 ? ` of ${min} or more` : ''}.`);
  }
  return n;
}

export const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
