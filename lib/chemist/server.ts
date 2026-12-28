import type { Prisma } from '@prisma/client';
import { clinicDate } from '@/lib/clinic-time';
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

/** Units given so far, by prescribed name. */
export function givenOf(rx: Rx): Map<string, number> {
  const given = new Map<string, number>();
  for (const i of rx.sales.flatMap((s) => s.items)) given.set(i.prescribedName, (given.get(i.prescribedName) ?? 0) + i.quantity);
  return given;
}

export function stateOf(rx: Rx): RxState {
  const given = givenOf(rx);
  if (isClosed(rx) || rx.items.every((i) => given.has(i.name))) return 'DONE';
  return rx.items.some((i) => given.has(i.name)) ? 'PARTLY' : 'WAITING';
}

export function wholeNumber(v: unknown, label: string, min = 1, max = 100_000): number {
  const n = Number(v);
  if (v === '' || v === null || !Number.isInteger(n) || n < min || n > max) {
    throw new ApiError(`Enter ${label} as a whole number${min > 0 ? ` of ${min} or more` : ''}.`);
  }
  return n;
}

export const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
