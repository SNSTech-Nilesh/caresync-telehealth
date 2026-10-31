import { prisma } from '@/lib/db/prisma';
import { createGoogleMeetLink } from './gmeet-service';
import { sendAppointmentAlerts } from './sms-service';

export interface TimeSlot {
  time: string; // e.g. "10:00 AM"
  isoString: string; // ISO datetime string
  available: boolean;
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
  // If no doctorId provided, pick the primary doctor
  const doctor = doctorId
    ? await prisma.doctorProfile.findUnique({
        where: { id: doctorId },
        include: { schedules: true },
      })
    : await prisma.doctorProfile.findFirst({
        include: { schedules: true },
      });

  if (!doctor) throw new Error('Doctor profile not found');

  const targetDate = new Date(`${date}T00:00:00`);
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

/**
 * Creates an appointment (Invoked by both Web UI and WhatsApp AI Agent)
 */
export async function bookAppointment({
  patientPhone,
  patientName,
  doctorId,
  scheduledAt,
  appointmentType = 'ONLINE',
  chiefComplaint,
  aiSymptomSummary,
  source = 'WEB',
}: {
  patientPhone: string;
  patientName: string;
  doctorId?: string;
  scheduledAt: Date | string;
  appointmentType: 'ONLINE' | 'OFFLINE';
  chiefComplaint?: string;
  aiSymptomSummary?: string;
  source?: 'WEB' | 'WHATSAPP';
}) {
  const scheduledDate = new Date(scheduledAt);

  // Find Doctor
  const doctor = doctorId
    ? await prisma.doctorProfile.findUnique({
        where: { id: doctorId },
        include: { user: true },
      })
    : await prisma.doctorProfile.findFirst({
        include: { user: true },
      });

  if (!doctor) throw new Error('Doctor profile not found');

  // Find or create Patient
  let patient = await prisma.user.findUnique({
    where: { phoneNumber: patientPhone },
  });

  if (!patient) {
    patient = await prisma.user.create({
      data: {
        phoneNumber: patientPhone,
        name: patientName,
        role: 'PATIENT',
      },
    });
  } else if (patientName && patient.name !== patientName) {
    patient = await prisma.user.update({
      where: { id: patient.id },
      data: { name: patientName },
    });
  }

  // Conflict check: Ensure slot is not already taken
  const conflict = await prisma.appointment.findFirst({
    where: {
      doctorId: doctor.id,
      scheduledAt: scheduledDate,
      status: { not: 'CANCELLED' },
    },
  });

  if (conflict) {
    throw new Error('This time slot is already booked. Please choose another slot.');
  }

  // Generate Google Meet Link if ONLINE
  let meetLink: string | null = null;
  if (appointmentType === 'ONLINE') {
    const meetResult = await createGoogleMeetLink({
      patientName: patient.name,
      doctorName: doctor.fullName,
      startTime: scheduledDate,
      durationMinutes: doctor.slotDurationMinutes,
    });
    meetLink = meetResult.meetLink;
  }

  // Create Appointment in Database
  const appointment = await prisma.appointment.create({
    data: {
      patientId: patient.id,
      doctorId: doctor.id,
      appointmentType,
      scheduledAt: scheduledDate,
      durationMinutes: doctor.slotDurationMinutes,
      status: 'SCHEDULED',
      meetLink,
      chiefComplaint,
      aiSymptomSummary,
      source,
    },
    include: {
      doctor: true,
      patient: true,
    },
  });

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
