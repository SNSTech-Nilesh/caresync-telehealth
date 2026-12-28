import { after } from 'next/server';
import { Prisma, type Appointment } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { createGoogleMeetLink } from './gmeet-service';
import { sendAppointmentAlerts } from './sms-service';
import { clinicDate, clinicDayBounds, clinicInstant, dayOfWeek as weekdayOf, formatDate, formatTime, isDate } from '@/lib/clinic-time';

/** A visit in one of these states no longer holds its time slot. */
const RELEASED = ['CANCELLED', 'NO_SHOW'];

/** User-facing booking error. `status` is the HTTP status the API layer should return. */
export class BookingError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'BookingError';
    this.status = status;
  }
}

export interface TimeSlot {
  time: string; // e.g. "10:00 AM"
  isoString: string; // ISO datetime string
  available: boolean;
}

type DbClient = Prisma.TransactionClient | typeof prisma;

/** Another person is paying for this time right now, or reception sent them a payment link for it. */
export function findHold(db: DbClient, doctorId: string, scheduledAt: Date, exceptPatientId?: string) {
  return db.bookingRequest.findFirst({
    where: {
      doctorId,
      scheduledAt,
      status: 'OPEN',
      heldUntil: { gt: new Date() },
      ...(exceptPatientId ? { patientId: { not: exceptPatientId } } : {}),
    },
    select: { heldUntil: true },
  });
}

export const heldMessage = (until: Date) =>
  `Someone is paying for this time. It opens again at ${formatTime(until)} if they do not finish.`;

/** Throws unless the time is free. A person's own hold never blocks them. Call it inside a transaction that holds the slot lock. */
export async function assertSlotFree(tx: DbClient, doctorId: string, scheduledAt: Date, exceptPatientId?: string) {
  const taken = await tx.appointment.findFirst({
    where: { doctorId, scheduledAt, status: { notIn: RELEASED } },
    select: { id: true },
  });
  if (taken) throw new BookingError('This time slot is already booked. Please choose another slot.');
  const hold = await findHold(tx, doctorId, scheduledAt, exceptPatientId);
  if (hold) throw new BookingError(heldMessage(hold.heldUntil), 409);
}

export const lockSlot = (tx: Prisma.TransactionClient, doctorId: string, scheduledAt: Date) =>
  lockKey(tx, `slot:${doctorId}:${scheduledAt.toISOString()}`);

/**
 * The doctor used when a request does not name one.
 * Deterministic: always the earliest-created profile, so a later-created profile can never displace it.
 */
export async function getPrimaryDoctor<I extends Prisma.DoctorProfileInclude | undefined>(include?: I) {
  return prisma.doctorProfile.findFirst({
    orderBy: { createdAt: 'asc' },
    ...(include ? { include } : {}),
  }) as Promise<Prisma.DoctorProfileGetPayload<{ include: I }> | null>;
}

/**
 * Calculates open, non-conflicting appointment slots for a given doctor on a specific date.
 */
export async function getDoctorAvailableSlots({
  doctorId,
  date,
  appointmentType = 'ONLINE',
}: {
  doctorId?: string;
  date: string; // YYYY-MM-DD
  appointmentType?: 'ONLINE' | 'OFFLINE';
}): Promise<TimeSlot[]> {
  const doctor = doctorId
    ? await prisma.doctorProfile.findUnique({
        where: { id: doctorId },
        include: { schedules: true },
      })
    : await getPrimaryDoctor({ schedules: true });

  if (!doctor) throw new BookingError('Doctor profile not found', 404);

  if (appointmentType === 'ONLINE' && !doctor.isOnlineEnabled) return [];
  if (appointmentType === 'OFFLINE' && !doctor.isOfflineEnabled) return [];

  if (!isDate(date)) {
    throw new BookingError('Invalid date', 400);
  }
  const dayOfWeek = weekdayOf(date); // 0 = Sun, 1 = Mon...

  // Find schedule for this day
  const schedule = doctor.schedules.find((s) => s.dayOfWeek === dayOfWeek);
  if (!schedule) return []; // Doctor does not work on this day

  if (appointmentType === 'ONLINE' && !schedule.isOnline) return [];
  if (appointmentType === 'OFFLINE' && !schedule.isOffline) return [];

  const slotDuration = doctor.slotDurationMinutes || 20;

  // Fetch all existing appointments for this doctor on this date
  const { dayStart, dayEnd } = clinicDayBounds(date);

  const [existingBookings, holds] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        doctorId: doctor.id,
        scheduledAt: { gte: dayStart, lte: dayEnd },
        status: { notIn: RELEASED },
      },
      select: { scheduledAt: true },
    }),
    prisma.bookingRequest.findMany({
      where: { doctorId: doctor.id, scheduledAt: { gte: dayStart, lte: dayEnd }, status: 'OPEN', heldUntil: { gt: new Date() } },
      select: { scheduledAt: true },
    }),
  ]);

  const bookedTimestamps = new Set([...existingBookings, ...holds].map((b) => b.scheduledAt.getTime()));

  const slots: TimeSlot[] = [];
  const closes = clinicInstant(date, schedule.endTime).getTime();
  const length = slotDuration * 60_000;
  // The last visit has to end by closing time.
  for (let t = clinicInstant(date, schedule.startTime).getTime(); t + length <= closes; t += length) {
    const start = new Date(t);
    slots.push({ time: formatTime(start), isoString: start.toISOString(), available: !bookedTimestamps.has(t) });
  }

  return slots;
}

export interface PatientVitalsInput {
  bloodPressure?: string;
  heartRate?: string;
  oxygenSaturation?: string;
  bodyTemperature?: string;
  respiratoryRate?: string;
  height?: string;
  weight?: string;
}

function generateBookingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 7; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function getDayBounds(date = new Date()): { dayStart: Date; dayEnd: Date } {
  return clinicDayBounds(clinicDate(date));
}

async function getNextDailyTokenNumber(db: DbClient, doctorId: string, appointmentDate: Date): Promise<number> {
  const { dayStart, dayEnd } = getDayBounds(appointmentDate);
  const agg = await db.appointment.aggregate({
    where: {
      doctorId,
      scheduledAt: { gte: dayStart, lte: dayEnd },
      tokenNumber: { not: null },
    },
    _max: { tokenNumber: true },
  });
  return (agg._max.tokenNumber || 0) + 1;
}

/**
 * Serialises writes for one key inside a transaction (released at commit/rollback).
 * Used so two concurrent requests for the same slot (or the same clinic day's tokens) cannot interleave.
 */
async function lockKey(tx: Prisma.TransactionClient, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}

/**
 * Counts how many checked-in patients are currently ahead of a given token on that appointment day.
 */
export async function getPatientsAheadCount(
  doctorId: string,
  tokenNumber: number,
  scheduledAt: Date | null
): Promise<number> {
  const { dayStart, dayEnd } = getDayBounds(scheduledAt || new Date());
  return prisma.appointment.count({
    where: {
      doctorId,
      status: 'CHECKED_IN',
      scheduledAt: { gte: dayStart, lte: dayEnd },
      tokenNumber: { lt: tokenNumber },
    },
  });
}

/**
 * Checks in an In-Clinic (OFFLINE) patient by appointment ID or Booking ID and issues a sequential daily Token #.
 */
export async function checkInAppointment({
  appointmentId,
  bookingCode,
}: {
  appointmentId?: unknown;
  bookingCode?: unknown;
}) {
  const id = typeof appointmentId === 'string' ? appointmentId : undefined;
  const cleanCode = typeof bookingCode === 'string' ? bookingCode.trim().toUpperCase() : undefined;
  if (!id && !cleanCode) {
    throw new BookingError('Booking ID or appointment ID is required to check in.');
  }

  // Lookup is exact: appointment UUID, or the 7-character Booking ID. No prefix matching.
  const appt = await prisma.appointment.findFirst({
    where: id ? { id } : { bookingCode: cleanCode },
  });

  if (!appt) {
    throw new BookingError('No appointment found with that Booking ID.', 404);
  }

  if (appt.appointmentType !== 'OFFLINE') {
    throw new BookingError('Tokens are only issued for In-Clinic visits. Online visits use Google Meet.');
  }

  // Lock per doctor per day so two check-ins cannot receive the same token number.
  return prisma.$transaction(async (tx) => {
    const { dayStart } = getDayBounds(appt.scheduledAt);
    await lockKey(tx, `checkin:${appt.doctorId}:${dayStart.toISOString()}`);

    // Read again behind the lock: a second press of the button gets the token the first one made.
    const now = await tx.appointment.findUniqueOrThrow({ where: { id: appt.id } });
    if (now.status === 'CANCELLED') throw new BookingError('Cannot check in a cancelled appointment.');
    if (now.status === 'COMPLETED') throw new BookingError('This consultation is already marked as completed.');
    if (now.status === 'CHECKED_IN' && now.tokenNumber) return now;
    if (clinicDate(now.scheduledAt) !== clinicDate()) {
      throw new BookingError(`This visit is booked for ${formatDate(now.scheduledAt)}. Tokens are given on the day of the visit.`);
    }

    const nextToken = await getNextDailyTokenNumber(tx, appt.doctorId, appt.scheduledAt);
    const { count } = await tx.appointment.updateMany({
      where: { id: appt.id, status: now.status },
      data: { status: 'CHECKED_IN', tokenNumber: nextToken, checkedInAt: new Date() },
    });
    if (!count) throw new BookingError('This visit has just changed. Refresh and try again.', 409);
    return { ...now, tokenNumber: nextToken };
  });
}

/** The account for a mobile number. A visit for "Self" also keeps the account's name right. */
export async function findOrCreatePatient({
  patientPhone,
  patientName,
  bookedForName,
  relation,
}: {
  patientPhone: string;
  patientName: string;
  bookedForName?: string;
  relation?: string;
}) {
  let patient = await prisma.user.findUnique({
    where: { phoneNumber: patientPhone },
  });

  if (patient && patient.role !== 'PATIENT') {
    throw new BookingError('This phone number belongs to a staff account and cannot be used for patient bookings.');
  }

  const isSelfBooking = !relation || relation.trim().toLowerCase() === 'self';

  if (!patient) {
    // Someone else may add the same number at the same moment; both then use one account.
    await prisma.user.createMany({ data: [{ phoneNumber: patientPhone, name: patientName, role: 'PATIENT' }], skipDuplicates: true });
    patient = await prisma.user.findUniqueOrThrow({ where: { phoneNumber: patientPhone } });
  } else if (isSelfBooking && (bookedForName || patientName)) {
    // If a "Self" booking arrives for an existing account (e.g. family member was booked first on a new number),
    // ensure the account owner's name reflects the "Self" patient.
    const selfName = (bookedForName || patientName).trim();
    if (selfName && patient.name !== selfName) {
      patient = await prisma.user.update({
        where: { id: patient.id },
        data: { name: selfName },
      });
    }
  }
  return patient;
}

type OpenFlags = { id: string; isOnlineEnabled: boolean; isOfflineEnabled: boolean };

function assertOpen(doctor: OpenFlags, type: 'ONLINE' | 'OFFLINE') {
  if (type === 'ONLINE' && !doctor.isOnlineEnabled) {
    throw new BookingError('Online video consultations are currently paused by the doctor.');
  }
  if (type === 'OFFLINE' && !doctor.isOfflineEnabled) {
    throw new BookingError('In-clinic visits are currently paused by the doctor.');
  }
}

/** The time must be a slot start on the doctor's published schedule for that day. */
export async function assertBookable(doctor: OpenFlags, scheduledAt: Date, type: 'ONLINE' | 'OFFLINE') {
  assertOpen(doctor, type);
  const slots = await getDoctorAvailableSlots({ doctorId: doctor.id, date: clinicDate(scheduledAt), appointmentType: type });
  if (!slots.some((s) => s.isoString === scheduledAt.toISOString())) {
    throw new BookingError('That time is not a bookable slot for this doctor. Please choose a listed slot.');
  }
}

/**
 * Creates an appointment (Invoked by both Web UI and WhatsApp AI Agent)
 */
export async function bookAppointment({
  patientPhone,
  patientName,
  bookedForName,
  relation,
  gender,
  dateOfBirth,
  doctorId,
  scheduledAt,
  appointmentType = 'ONLINE',
  chiefComplaint,
  aiSymptomSummary,
  source = 'WEB',
  vitals,
  checkInNow = false,
  walkIn = false,
  allowPastToday = false,
  maxUnpaid,
  paid,
}: {
  patientPhone: string;
  patientName: string;
  bookedForName?: string;
  relation?: string;
  gender?: string;
  dateOfBirth?: string;
  doctorId?: string;
  scheduledAt: Date | string;
  appointmentType: 'ONLINE' | 'OFFLINE';
  chiefComplaint?: string;
  aiSymptomSummary?: string;
  source?: 'WEB' | 'WHATSAPP' | 'DOCTOR_ADMIN';
  vitals?: PatientVitalsInput;
  checkInNow?: boolean;
  /** Staff only: seen in token order right now, without a published slot. */
  walkIn?: boolean;
  /** Staff only: reuse a slot from earlier today, e.g. after a no-show. */
  allowPastToday?: boolean;
  /** Refuses the booking when the patient already has this many unpaid clinic visits coming up. */
  maxUnpaid?: number;
  /** Set once Razorpay has confirmed the money. `record` runs inside the booking transaction. */
  paid?: { rupees: number; record: (tx: Prisma.TransactionClient, appointmentId: string) => Promise<void> };
}) {
  if (walkIn) {
    scheduledAt = new Date();
    appointmentType = 'OFFLINE';
    checkInNow = true;
  }
  const scheduledDate = new Date(scheduledAt);
  if (Number.isNaN(scheduledDate.getTime())) {
    throw new BookingError('Invalid appointment time.');
  }
  const lateButToday = allowPastToday && clinicDate(scheduledDate) === clinicDate();
  if (!walkIn && !lateButToday && scheduledDate.getTime() <= Date.now()) {
    throw new BookingError('That time has already passed. Please choose a future slot.');
  }

  // Find Doctor
  const doctor = doctorId
    ? await prisma.doctorProfile.findUnique({
        where: { id: doctorId },
        include: { user: true },
      })
    : await getPrimaryDoctor({ user: true });

  if (!doctor) throw new BookingError('Doctor profile not found', 404);

  if (walkIn) assertOpen(doctor, appointmentType);
  else await assertBookable(doctor, scheduledDate, appointmentType);

  const patient = await findOrCreatePatient({ patientPhone, patientName, bookedForName, relation });

  const visitPatientName = (bookedForName || patientName || patient.name).trim();
  const visitRelation = relation?.trim() || (bookedForName && bookedForName.trim() !== patient.name ? 'Family' : 'Self');

  // Early check so we don't create a Meet room for a taken slot. It runs again inside the locked transaction.
  // A walk-in has no slot of its own, so it can never clash with one.
  if (!walkIn) await assertSlotFree(prisma, doctor.id, scheduledDate, patient.id);

  const createMeet = async () =>
    appointmentType === 'ONLINE'
      ? (
          await createGoogleMeetLink({
            patientName: visitPatientName,
            doctorName: doctor.fullName,
            startTime: scheduledDate,
            durationMinutes: doctor.slotDurationMinutes,
          })
        ).meetLink
      : null;
  // Razorpay can report one payment several times at once, so a paid visit gets its room only after it is saved.
  let meetLink = paid ? null : await createMeet();

  const shouldCheckInImmediately = Boolean(checkInNow && appointmentType === 'OFFLINE');
  const now = new Date();

  const appointment = await prisma.$transaction(
    async (tx) => {
      // Serialise all bookings for this doctor + slot. Without this, concurrent requests
      // can all pass the conflict check before any of them inserts.
      await lockSlot(tx, doctor.id, scheduledDate);
      if (!walkIn) await assertSlotFree(tx, doctor.id, scheduledDate, patient.id);
      if (maxUnpaid !== undefined) {
        await lockKey(tx, `unpaid:${patient.id}`);
        const waiting = await tx.appointment.count({
          where: { patientId: patient.id, status: 'SCHEDULED', appointmentType: 'OFFLINE', paidAt: null, scheduledAt: { gt: now } },
        });
        if (waiting >= maxUnpaid) {
          throw new BookingError(`You already have ${maxUnpaid} clinic visits to pay for. Pay online for this one, or call the clinic.`, 409);
        }
      }

      // Generate unique 7-character Booking ID (e.g. ABC123X)
      let bookingCode = generateBookingCode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const exists = await tx.appointment.findUnique({ where: { bookingCode } });
        if (!exists) break;
        bookingCode = generateBookingCode();
      }

      // Same lock as checkInAppointment, so a walk-in and a check-in never share a token.
      if (shouldCheckInImmediately) {
        const { dayStart } = getDayBounds(scheduledDate);
        await lockKey(tx, `checkin:${doctor.id}:${dayStart.toISOString()}`);
      }
      const initialTokenNumber = shouldCheckInImmediately
        ? await getNextDailyTokenNumber(tx, doctor.id, scheduledDate)
        : null;

      const created = await tx.appointment.create({
        data: {
          bookingCode,
          patientId: patient.id,
          bookedForName: visitPatientName,
          relation: visitRelation,
          ...(gender?.trim() ? { gender: gender.trim() } : {}),
          ...(dateOfBirth?.trim() ? { dateOfBirth: dateOfBirth.trim() } : {}),
          doctorId: doctor.id,
          appointmentType,
          scheduledAt: scheduledDate,
          durationMinutes: doctor.slotDurationMinutes,
          status: shouldCheckInImmediately ? 'CHECKED_IN' : 'SCHEDULED',
          ...(initialTokenNumber !== null ? { tokenNumber: initialTokenNumber, checkedInAt: now } : {}),
          meetLink,
          chiefComplaint,
          aiSymptomSummary,
          source,
          ...(paid ? { feeAmount: paid.rupees, paymentMethod: 'RAZORPAY', paidAt: now } : {}),
          ...(vitals?.bloodPressure ? { bloodPressure: vitals.bloodPressure } : {}),
          ...(vitals?.heartRate ? { heartRate: vitals.heartRate } : {}),
          ...(vitals?.oxygenSaturation ? { oxygenSaturation: vitals.oxygenSaturation } : {}),
          ...(vitals?.bodyTemperature ? { bodyTemperature: vitals.bodyTemperature } : {}),
          ...(vitals?.respiratoryRate ? { respiratoryRate: vitals.respiratoryRate } : {}),
          ...(vitals?.height ? { height: vitals.height } : {}),
          ...(vitals?.weight ? { weight: vitals.weight } : {}),
        },
        include: {
          doctor: true,
          patient: true,
        },
      });
      await paid?.record(tx, created.id);
      // They have a visit now, so any unpaid attempt of theirs stops being a lead.
      await tx.bookingRequest.updateMany({
        where: { patientId: patient.id, patientName: { equals: visitPatientName, mode: 'insensitive' }, status: 'OPEN' },
        data: { status: 'REPLACED', heldUntil: now },
      });
      return created;
    },
    { timeout: 15000 }
  );

  if (paid && appointmentType === 'ONLINE') {
    meetLink = await createMeet();
    await prisma.appointment.update({ where: { id: appointment.id }, data: { meetLink } });
    appointment.meetLink = meetLink;
  }

  // Format scheduled time for SMS e.g. "Oct 31, 2026 at 03:00 PM"
  const formattedTime = scheduledDate.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });

  // The visit is saved, so the person sees it now and the messages go out right after.
  after(() => sendAppointmentAlerts({
    patientPhone: patient.phoneNumber,
    patientName: patient.name,
    doctorPhone: doctor.user.phoneNumber,
    doctorName: doctor.fullName,
    appointmentType,
    scheduledTime: formattedTime,
    meetLink,
    clinicAddress: doctor.clinicAddress,
    chiefComplaint,
  }).catch((err) => console.error('[Booking messages]', err)));

  return appointment;
}

/** How many unpaid clinic visits one account may have waiting, so nobody can fill the diary for free. */
const MAX_UNPAID = 3;

/** Books a clinic visit whose fee reception collects on the day. */
export const bookPayAtClinic = (booking: Omit<Parameters<typeof bookAppointment>[0], 'appointmentType' | 'paid' | 'maxUnpaid'>) =>
  bookAppointment({ ...booking, appointmentType: 'OFFLINE', maxUnpaid: MAX_UNPAID });

/** The visit the WhatsApp assistant means when someone asks to cancel. */
export async function latestScheduledVisit({ patientPhone }: { patientPhone: string }) {
  const cleanPhone = patientPhone.replace(/^\+91/, '').slice(-10);
  const patient = await prisma.user.findFirst({
    where: { phoneNumber: { contains: cleanPhone } },
  });

  if (!patient) throw new Error('No patient record found for this phone number.');

  const appointment = await prisma.appointment.findFirst({
    where: {
      patientId: patient.id,
      status: 'SCHEDULED',
    },
    orderBy: { createdAt: 'desc' },
    include: { doctor: true },
  });

  if (!appointment) throw new Error('No active scheduled appointment found to cancel.');

  return appointment;
}

export async function updatePatientName({
  patientPhone,
  newName,
}: {
  patientPhone: string;
  newName: string;
}) {
  const cleanPhone = patientPhone.replace(/^\+91/, '').slice(-10);
  const patient = await prisma.user.findFirst({
    where: { phoneNumber: { contains: cleanPhone } },
  });

  if (!patient) throw new Error('No patient record found for this phone number.');

  const updated = await prisma.user.update({
    where: { id: patient.id },
    data: { name: newName },
  });

  return {
    success: true,
    new_name: updated.name,
  };
}

/** The parts of a new visit the booking screens show. */
export const confirmedView = (a: Appointment) => ({
  id: a.id,
  bookingCode: a.bookingCode,
  bookedForName: a.bookedForName,
  appointmentType: a.appointmentType,
  scheduledAt: a.scheduledAt,
  meetLink: a.meetLink,
  tokenNumber: a.tokenNumber,
  feeDue: a.appointmentType === 'OFFLINE' && !a.paidAt,
});
