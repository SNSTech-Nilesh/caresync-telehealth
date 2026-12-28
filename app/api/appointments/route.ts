import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getDoctorAvailableSlots, bookAppointment, getPatientsAheadCount, BookingError } from '@/lib/services/booking-service';

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const isSlotsQuery = searchParams.get('slots') === 'true';
    const date = searchParams.get('date');
    const doctorId = searchParams.get('doctorId') || undefined;
    const patientPhone = searchParams.get('patientPhone') || undefined;
    const type = (searchParams.get('type') as 'ONLINE' | 'OFFLINE') || 'ONLINE';

    // 1. Slots availability query
    if (isSlotsQuery && date) {
      const slots = await getDoctorAvailableSlots({
        doctorId,
        date,
        appointmentType: type,
      });
      return NextResponse.json({ date, slots });
    }

    // 2. Doctor's appointments query: Doctor sees all appointments scheduled for them
    if (doctorId) {
      const appointments = await prisma.appointment.findMany({
        where: { doctorId },
        include: { patient: true, doctor: true },
        orderBy: { scheduledAt: 'asc' },
      });
      return NextResponse.json({ appointments });
    }

    // 3. Patient's appointments query: Patient only sees their own appointments
    if (patientPhone) {
      const cleanDigits = patientPhone.replace(/\D/g, '');
      const last10 = cleanDigits.slice(-10);

      const patient = await prisma.user.findFirst({
        where: {
          OR: [
            { phoneNumber: patientPhone },
            { phoneNumber: `+91${last10}` },
            { phoneNumber: last10 },
          ],
        },
      });

      if (!patient) return NextResponse.json({ appointments: [] });

      const appointments = await prisma.appointment.findMany({
        where: { patientId: patient.id },
        include: { doctor: true, patient: true },
        orderBy: { scheduledAt: 'desc' },
      });

      const enrichedAppointments = await Promise.all(
        appointments.map(async (appt) => {
          if (appt.status === 'CHECKED_IN' && appt.tokenNumber) {
            const patientsAhead = await getPatientsAheadCount(
              appt.doctorId,
              appt.tokenNumber,
              appt.scheduledAt
            );
            return { ...appt, patientsAhead };
          }
          return appt;
        })
      );

      return NextResponse.json({ appointments: enrichedAppointments });
    }

    // Default: Never leak patient records without specific doctor or patient identifier
    return NextResponse.json({ appointments: [] });
  } catch (error) {
    console.error('[Appointments GET Error]:', error);
    if (error instanceof BookingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: 'Failed to fetch appointments' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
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
      source = 'WEB',
      bloodPressure,
      heartRate,
      oxygenSaturation,
      bodyTemperature,
      respiratoryRate,
      height,
      weight,
      checkInNow,
    } = body;

    if (!patientPhone || !patientName || !scheduledAt) {
      return NextResponse.json(
        { error: 'Missing required booking details (phone, name, time)' },
        { status: 400 }
      );
    }

    if (chiefComplaint && String(chiefComplaint).length > 1000) {
      return NextResponse.json({ error: 'Chief complaint must be 1000 characters or fewer' }, { status: 400 });
    }

    const appointment = await bookAppointment({
      patientPhone,
      patientName,
      bookedForName,
      relation,
      gender,
      dateOfBirth,
      doctorId,
      scheduledAt,
      appointmentType,
      chiefComplaint,
      source,
      checkInNow: Boolean(checkInNow),
      vitals: {
        bloodPressure,
        heartRate,
        oxygenSaturation,
        bodyTemperature,
        respiratoryRate,
        height,
        weight,
      },
    });

    return NextResponse.json({ success: true, appointment });
  } catch (error: unknown) {
    console.error('[Appointments POST Error]:', error);
    // Only our own, user-facing booking errors are returned. Anything else (including Prisma
    // errors, whose messages contain query internals) gets a generic message.
    if (error instanceof BookingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: 'Failed to book appointment' }, { status: 500 });
  }
}
