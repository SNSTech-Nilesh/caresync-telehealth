import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import {
  bookAppointment,
  getDoctorAvailableSlots,
  getPatientsAheadCount,
  confirmedView,
  getPrimaryDoctor,
} from '@/lib/services/booking-service';
import { closeOldLinks, syncDue } from '@/lib/services/payment-service';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { clinicDayBounds, isBirthDate, isDate } from '@/lib/clinic-time';
import { toIndianE164 } from '@/lib/auth/phone';

const VISIT_INCLUDE = {
  patient: { select: { id: true, name: true, phoneNumber: true } },
  payments: { where: { status: { notIn: ['CREATED', 'CLOSED'] } }, select: { status: true, amount: true } },
  prescription: {
    select: { id: true, number: true, status: true, issuedAt: true, revision: true, printedAt: true, medicinesPrintedAt: true },
  },
} satisfies Prisma.AppointmentInclude;

export async function GET(req: NextRequest) {
  return handle('Appointments GET', async () => {
    const q = req.nextUrl.searchParams;
    const date = q.get('date');

    // Open slots are public so people can look before signing in.
    if (q.get('slots') === 'true' && date) {
      const slots = await getDoctorAvailableSlots({
        doctorId: q.get('doctorId') || undefined,
        date,
        appointmentType: q.get('type') === 'OFFLINE' ? 'OFFLINE' : 'ONLINE',
      });
      return NextResponse.json({ date, slots });
    }

    const user = await requireUser(req, 'PATIENT', 'DOCTOR', 'RECEPTIONIST');

    // Patients only ever get their own visits, whatever they ask for.
    if (user.role === 'PATIENT') {
      await syncDue(user.id);
      const rows = await prisma.appointment.findMany({
        where: { patientId: user.id },
        include: VISIT_INCLUDE,
        orderBy: { scheduledAt: 'desc' },
      });
      const appointments = await Promise.all(
        rows.map(async ({ aiSymptomSummary: _ai, doctorNotes: _notes, ...a }) => ({
          ...a,
          prescription: a.prescription?.status === 'ISSUED' ? a.prescription : null,
          patientsAhead:
            a.status === 'CHECKED_IN' && a.tokenNumber
              ? await getPatientsAheadCount(a.doctorId, a.tokenNumber, a.scheduledAt)
              : undefined,
        }))
      );
      return NextResponse.json({ appointments });
    }

    // Staff: one day, or a search across all days.
    const doctorId = user.doctorProfile?.id ?? (await getPrimaryDoctor())?.id;
    if (!doctorId) return NextResponse.json({ appointments: [] });
    const search = q.get('q')?.trim().replace(/^#/, '');
    const day = isDate(date) ? clinicDayBounds(date) : null;
    if (!search && !day) throw new ApiError('Choose a day or enter a search.');

    // A booking code has digits in it too, and must not be looked up as part of a mobile number.
    const digits = search && !/[a-z]/i.test(search) ? search.replace(/\D/g, '') : '';
    const rows = await prisma.appointment.findMany({
      where: {
        doctorId,
        ...(search
          ? {
              OR: [
                { bookedForName: { contains: search, mode: 'insensitive' as const } },
                { bookingCode: { equals: search.toUpperCase() } },
                { patient: { name: { contains: search, mode: 'insensitive' as const } } },
                ...(digits.length >= 4 ? [{ patient: { phoneNumber: { contains: digits.slice(-10) } } }] : []),
              ],
            }
          : { scheduledAt: { gte: day!.dayStart, lte: day!.dayEnd } }),
      },
      include: VISIT_INCLUDE,
      orderBy: { scheduledAt: search ? 'desc' : 'asc' },
      take: search ? 50 : undefined,
    });

    // Reception runs the desk; clinical notes stay between doctor and patient.
    const appointments =
      user.role === 'RECEPTIONIST'
        ? rows.map(({ doctorNotes: _n, aiSymptomSummary: _s, ...a }) => ({
            ...a,
            prescription: a.prescription?.status === 'ISSUED' ? a.prescription : null,
          }))
        : rows;
    return NextResponse.json({ appointments });
  });
}

export async function POST(req: NextRequest) {
  return handle('Appointments POST', async () => {
    // Staff only. Patients book through /api/bookings, where the fee is paid first.
    const user = await requireUser(req, 'DOCTOR', 'RECEPTIONIST');
    const body = await readJson(req);

    const text = (v: unknown, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
    const patientPhone = toIndianE164(String(body.patientPhone ?? ''));
    const patientName = text(body.patientName);
    if (!patientPhone) throw new ApiError('Enter a valid 10-digit mobile number.');
    if (!patientName) throw new ApiError('Enter the patient’s name.');

    if (body.relation && String(body.relation).toLowerCase() !== 'self' && !text(body.bookedForName)) {
      throw new ApiError('Enter the name of the person the visit is for.');
    }

    const walkIn = body.walkIn === true;
    if (!walkIn && !body.scheduledAt) throw new ApiError('Choose a time.');

    const dateOfBirth = text(body.dateOfBirth);
    if (dateOfBirth && !isBirthDate(dateOfBirth)) throw new ApiError('Enter a valid date of birth.');

    const v = body.vitals ?? {};
    const appointment = await bookAppointment({
      patientPhone,
      patientName,
      bookedForName: text(body.bookedForName),
      relation: text(body.relation, 40),
      gender: text(body.gender, 20),
      dateOfBirth,
      doctorId: user.doctorProfile?.id,
      scheduledAt: body.scheduledAt,
      appointmentType: body.appointmentType === 'OFFLINE' ? 'OFFLINE' : 'ONLINE',
      chiefComplaint: text(body.chiefComplaint, 1000),
      source: 'DOCTOR_ADMIN',
      checkInNow: body.checkInNow === true,
      walkIn,
      allowPastToday: true,
      vitals: {
        bloodPressure: text(v.bloodPressure, 20),
        heartRate: text(v.heartRate, 20),
        oxygenSaturation: text(v.oxygenSaturation, 20),
        bodyTemperature: text(v.bodyTemperature, 20),
        respiratoryRate: text(v.respiratoryRate, 20),
        height: text(v.height, 20),
        weight: text(v.weight, 20),
      },
    });

    await closeOldLinks(appointment.patientId);

    return NextResponse.json({
      success: true,
      appointment: confirmedView(appointment),
    });
  });
}
