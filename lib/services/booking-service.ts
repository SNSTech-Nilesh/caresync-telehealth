import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { createGoogleMeetLink } from './gmeet-service';
import { sendAppointmentAlerts } from './sms-service';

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

/** Formats a Date as YYYY-MM-DD in server local time (matches how slots are generated). */
function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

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

  const targetDate = new Date(`${date}T00:00:00`);
  if (Number.isNaN(targetDate.getTime())) throw new BookingError('Invalid date', 400);
  const dayOfWeek = targetDate.getDay(); // 0 = Sun, 1 = Mon...

  // Find schedule for this day
  const schedule = doctor.schedules.find((s) => s.dayOfWeek === dayOfWeek);
  if (!schedule) return []; // Doctor does not work on this day

  if (appointmentType === 'ONLINE' && !schedule.isOnline) return [];
  if (appointmentType === 'OFFLINE' && !schedule.isOffline) return [];

  // Parse start and end times (e.g. "09:00" to "17:00")
  const [startHour, startMin] = schedule.startTime.split(':').map(Number);
  const [endHour, endMin] = schedule.endTime.split(':').map(Number);

  const slotDuration = doctor.slotDurationMinutes || 20;

  // Fetch all existing appointments for this doctor on this date
  const dayStart = new Date(`${date}T00:00:00.000Z`);
  const dayEnd = new Date(`${date}T23:59:59.999Z`);

  const existingBookings = await prisma.appointment.findMany({
    where: {
      doctorId: doctor.id,
      scheduledAt: { gte: dayStart, lte: dayEnd },
      status: { not: 'CANCELLED' },
    },
    select: { scheduledAt: true, durationMinutes: true },
  });

  const bookedTimestamps = new Set(
    existingBookings.map((b) => b.scheduledAt.getTime())
  );

  const slots: TimeSlot[] = [];
  const currentSlotTime = new Date(targetDate);
  currentSlotTime.setHours(startHour, startMin, 0, 0);

  const dayEndTime = new Date(targetDate);
  dayEndTime.setHours(endHour, endMin, 0, 0);

  while (currentSlotTime < dayEndTime) {
    const isBooked = bookedTimestamps.has(currentSlotTime.getTime());

    // Format display string e.g. "09:20 AM"
    const hours = currentSlotTime.getHours();
    const minutes = currentSlotTime.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const formattedHours = hours % 12 || 12;
    const formattedMinutes = minutes < 10 ? `0${minutes}` : minutes;
    const timeDisplay = `${formattedHours}:${formattedMinutes} ${ampm}`;

    slots.push({
      time: timeDisplay,
      isoString: currentSlotTime.toISOString(),
      available: !isBooked,
    });

    // Advance by slot duration
    currentSlotTime.setMinutes(currentSlotTime.getMinutes() + slotDuration);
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
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(date);
  dayEnd.setHours(23, 59, 59, 999);
  return { dayStart, dayEnd };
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
  appointmentId?: string;
  bookingCode?: string;
}) {
  const cleanCode = bookingCode?.trim().toUpperCase();
  if (!appointmentId && !cleanCode) {
    throw new BookingError('Booking ID or appointment ID is required to check in.');
  }

  // Lookup is exact: appointment UUID, or the 7-character Booking ID. No prefix matching.
  const appt = await prisma.appointment.findFirst({
    where: appointmentId ? { id: appointmentId } : { bookingCode: cleanCode },
    include: { patient: true, doctor: true },
  });

  if (!appt) {
    throw new BookingError('No appointment found with that Booking ID.', 404);
  }

  if (appt.appointmentType !== 'OFFLINE') {
    throw new BookingError('Tokens are only issued for In-Clinic visits. Online visits use Google Meet.');
  }

  if (appt.status === 'CANCELLED') {
    throw new BookingError('Cannot check in a cancelled appointment.');
  }

  if (appt.status === 'COMPLETED') {
    throw new BookingError('This consultation is already marked as completed.');
  }

  if (appt.status === 'CHECKED_IN' && appt.tokenNumber) {
    return appt;
  }

  // Lock per doctor per day so two check-ins cannot receive the same token number.
  return prisma.$transaction(async (tx) => {
    const { dayStart } = getDayBounds(appt.scheduledAt);
    await lockKey(tx, `checkin:${appt.doctorId}:${dayStart.toISOString()}`);

    const nextToken = await getNextDailyTokenNumber(tx, appt.doctorId, appt.scheduledAt);
    return tx.appointment.update({
      where: { id: appt.id },
      data: {
        status: 'CHECKED_IN',
        tokenNumber: nextToken,
        checkedInAt: new Date(),
      },
      include: { patient: true, doctor: true },
    });
  });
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
}) {
  const scheduledDate = new Date(scheduledAt);
  if (Number.isNaN(scheduledDate.getTime())) {
    throw new BookingError('Invalid appointment time.');
  }
  if (scheduledDate.getTime() <= Date.now()) {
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

  if (appointmentType === 'ONLINE' && !doctor.isOnlineEnabled) {
    throw new BookingError('Online video consultations are currently paused by the doctor.');
  }
  if (appointmentType === 'OFFLINE' && !doctor.isOfflineEnabled) {
    throw new BookingError('In-clinic visits are currently paused by the doctor.');
  }

  // The time must be a slot start on the doctor's published schedule for that day.
  const scheduleSlots = await getDoctorAvailableSlots({
    doctorId: doctor.id,
    date: formatLocalDate(scheduledDate),
    appointmentType,
  });
  const onSchedule = scheduleSlots.some((s) => s.isoString === scheduledDate.toISOString());
  if (!onSchedule) {
    throw new BookingError('That time is not a bookable slot for this doctor. Please choose a listed slot.');
  }

  // Find or create Patient
  let patient = await prisma.user.findUnique({
    where: { phoneNumber: patientPhone },
  });

  if (patient && patient.role === 'DOCTOR') {
    throw new BookingError('This phone number belongs to a Doctor account and cannot be used for patient bookings.');
  }

  const isSelfBooking = !relation || relation.trim().toLowerCase() === 'self';

  if (!patient) {
    patient = await prisma.user.create({
      data: {
        phoneNumber: patientPhone,
        name: patientName,
        role: 'PATIENT',
      },
    });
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

  const visitPatientName = (bookedForName || patientName || patient.name).trim();
  const visitRelation = relation?.trim() || (bookedForName && bookedForName.trim() !== patient.name ? 'Family' : 'Self');

  // Early, non-authoritative conflict check so we don't create a Meet room for a taken slot.
  // The authoritative check runs again inside the locked transaction below.
  const earlyConflict = await prisma.appointment.findFirst({
    where: {
      doctorId: doctor.id,
      scheduledAt: scheduledDate,
      status: { not: 'CANCELLED' },
    },
    select: { id: true },
  });
  if (earlyConflict) {
    throw new BookingError('This time slot is already booked. Please choose another slot.');
  }

  // Generate Google Meet Link if ONLINE
  let meetLink: string | null = null;
  if (appointmentType === 'ONLINE') {
    const meetResult = await createGoogleMeetLink({
      patientName: visitPatientName,
      doctorName: doctor.fullName,
      startTime: scheduledDate,
      durationMinutes: doctor.slotDurationMinutes,
    });
    meetLink = meetResult.meetLink;
  }

  const shouldCheckInImmediately = Boolean(checkInNow && appointmentType === 'OFFLINE');
  const now = new Date();

  const appointment = await prisma.$transaction(
    async (tx) => {
      // Serialise all bookings for this doctor + slot. Without this, concurrent requests
      // can all pass the conflict check before any of them inserts.
      await lockKey(tx, `slot:${doctor.id}:${scheduledDate.toISOString()}`);

      const conflict = await tx.appointment.findFirst({
        where: {
          doctorId: doctor.id,
          scheduledAt: scheduledDate,
          status: { not: 'CANCELLED' },
        },
        select: { id: true },
      });
      if (conflict) {
        throw new BookingError('This time slot is already booked. Please choose another slot.');
      }

      // Generate unique 7-character Booking ID (e.g. ABC123X)
      let bookingCode = generateBookingCode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const exists = await tx.appointment.findUnique({ where: { bookingCode } });
        if (!exists) break;
        bookingCode = generateBookingCode();
      }

      const initialTokenNumber = shouldCheckInImmediately
        ? await getNextDailyTokenNumber(tx, doctor.id, scheduledDate)
        : null;

      return tx.appointment.create({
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
    },
    { timeout: 15000 }
  );

  // Format scheduled time for SMS e.g. "Oct 31, 2026 at 03:00 PM"
  const formattedTime = scheduledDate.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  // Trigger automated SMS notifications
  await sendAppointmentAlerts({
    patientPhone: patient.phoneNumber,
    patientName: patient.name,
    doctorPhone: doctor.user.phoneNumber,
    doctorName: doctor.fullName,
    appointmentType,
    scheduledTime: formattedTime,
    meetLink,
    clinicAddress: doctor.clinicAddress,
    chiefComplaint,
  });

  return appointment;
}

export async function cancelLatestAppointment({ patientPhone }: { patientPhone: string }) {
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

  const updated = await prisma.appointment.update({
    where: { id: appointment.id },
    data: { status: 'CANCELLED' },
  });

  return {
    success: true,
    cancelled_id: updated.id,
    doctor_name: appointment.doctor.fullName,
    scheduled_at: appointment.scheduledAt,
  };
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
