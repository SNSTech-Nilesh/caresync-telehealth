import { prisma } from '@/lib/db/prisma';
import { BookingError } from './booking-service';

/** Everything the app holds about one patient account: visits, their prescriptions, payment records, booking holds and the login. */
export async function patientDataSummary(patientId: string) {
  const [visits, requests, payments] = await Promise.all([
    prisma.appointment.count({ where: { patientId } }),
    prisma.bookingRequest.count({ where: { patientId } }),
    prisma.payment.count({ where: { OR: [{ request: { patientId } }, { appointment: { is: { patientId } } }] } }),
  ]);
  return { visits, requests, payments };
}

/**
 * Deletes a patient's account and all of their data. Refused while they still have a visit to attend,
 * so no paid visit disappears before it happens.
 */
export async function deletePatientAccount(patientId: string) {
  const upcoming = await prisma.appointment.count({ where: { patientId, status: { in: ['SCHEDULED', 'CHECKED_IN'] } } });
  if (upcoming) throw new BookingError('Cancel or finish your upcoming visits before you delete your data.', 409);

  await prisma.$transaction(async (tx) => {
    // Payments first: they point at visits and booking holds, and visits hold prescriptions (removed with them).
    await tx.payment.deleteMany({ where: { OR: [{ request: { patientId } }, { appointment: { is: { patientId } } }] } });
    await tx.appointment.deleteMany({ where: { patientId } });
    await tx.bookingRequest.deleteMany({ where: { patientId } });
    await tx.user.delete({ where: { id: patientId } });
  });
}
