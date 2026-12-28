import type { BookingRequest, Payment } from '@prisma/client';
import type { UserWithProfile } from '@/lib/auth/user-payload';
import { getPrimaryDoctor } from '@/lib/services/booking-service';
import type { Lead } from '@/lib/types/booking';

export const leadDoctorId = async (user: UserWithProfile) => user.doctorProfile?.id ?? (await getPrimaryDoctor())?.id ?? '';

export function leadState(r: BookingRequest & { payments: Payment[] }): Lead['state'] {
  if (+r.heldUntil > Date.now() && r.payments.length) return r.payments[0].kind === 'LINK' ? 'LINK_SENT' : 'PAYING';
  if (r.outcome === 'CALL_LATER' || r.outcome === 'NOT_INTERESTED') return r.outcome;
  return 'TO_CALL';
}
