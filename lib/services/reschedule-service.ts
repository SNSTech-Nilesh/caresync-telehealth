import { prisma } from '@/lib/db/prisma';
import { createGoogleMeetLink } from './gmeet-service';
import { BookingError, assertBookable, findHold, heldMessage, lockSlot } from './booking-service';
import { CHANGE_HOURS, changeOpen } from '../visit-changes';

type VisitType = 'ONLINE' | 'OFFLINE';
const RELEASED = ['CANCELLED', 'NO_SHOW'];

/**
 * Moves a booked visit to another listed time, and/or switches it between video and clinic.
 * The new time must be a published slot for the chosen type and must be free (the visit's own old time does not count as taken).
 * Money: a visit paid at the clinic stays at the clinic, and a clinic visit still to pay can only become a video call once paid online.
 */
export async function rescheduleVisit({
  visitId,
  patientId,
  scheduledAt,
  appointmentType,
}: {
  visitId: string;
  patientId: string;
  scheduledAt?: string;
  appointmentType?: VisitType;
}) {
  const visit = await prisma.appointment.findFirst({ where: { id: visitId, patientId }, include: { doctor: true } });
  if (!visit) throw new BookingError('Visit not found.', 404);
  if (visit.status !== 'SCHEDULED') throw new BookingError('Only a booked visit can be changed.');
  if (!changeOpen(visit.scheduledAt)) {
    throw new BookingError(`Changes close ${CHANGE_HOURS} hours before the visit. Call the clinic if you need to change it.`, 409);
  }

  const type: VisitType = appointmentType ?? (visit.appointmentType as VisitType);
  if (type !== 'ONLINE' && type !== 'OFFLINE') throw new BookingError('Choose a video call or a clinic visit.');
  const when = scheduledAt ? new Date(scheduledAt) : visit.scheduledAt;
  if (Number.isNaN(when.getTime())) throw new BookingError('Invalid appointment time.');
  if (when.getTime() <= Date.now()) throw new BookingError('That time has already passed. Please choose a future slot.');
  if (when.getTime() === visit.scheduledAt.getTime() && type === visit.appointmentType) {
    throw new BookingError('Choose a different time or visit type.');
  }

  const doctor = visit.doctor;
  const paidAtClinic = Boolean(visit.paidAt) && visit.paymentMethod !== 'RAZORPAY';
  if (type === 'ONLINE' && visit.appointmentType === 'OFFLINE' && paidAtClinic) {
    throw new BookingError('This fee was paid at the clinic, so the visit has to stay at the clinic.', 409);
  }
  if (type === 'ONLINE' && visit.appointmentType === 'OFFLINE' && doctor.consultationFee > 0 && !visit.paidAt) {
    throw new BookingError('Pay online to change this to a video call. Cancel this visit and book a video call instead.', 409);
  }

  // Must be a published slot for that type, with the doctor open for it.
  await assertBookable(doctor, when, type);

  const meetLink =
    type === 'ONLINE'
      ? (visit.meetLink ??
        (
          await createGoogleMeetLink({
            patientName: visit.bookedForName || 'Patient',
            doctorName: doctor.fullName,
            startTime: when,
            durationMinutes: doctor.slotDurationMinutes,
          })
        ).meetLink)
      : null;

  await prisma.$transaction(async (tx) => {
    await lockSlot(tx, doctor.id, when);
    const taken = await tx.appointment.findFirst({
      where: { doctorId: doctor.id, scheduledAt: when, status: { notIn: RELEASED }, id: { not: visit.id } },
      select: { id: true },
    });
    if (taken) throw new BookingError('This time slot is already booked. Please choose another slot.');
    const hold = await findHold(tx, doctor.id, when, patientId);
    if (hold) throw new BookingError(heldMessage(hold.heldUntil), 409);
    await tx.appointment.update({
      where: { id: visit.id },
      data: { scheduledAt: when, appointmentType: type, meetLink, durationMinutes: doctor.slotDurationMinutes },
    });
  });

  return { scheduledAt: when.toISOString(), appointmentType: type };
}
