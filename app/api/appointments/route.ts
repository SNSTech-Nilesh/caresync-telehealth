import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getDoctorAvailableSlots, bookAppointment } from '@/lib/services/booking-service';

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

    // 2. Doctor's appointments query
    if (doctorId) {
      const appointments = await prisma.appointment.findMany({
        where: { doctorId },
        include: { patient: true },
        orderBy: { scheduledAt: 'asc' },
      });
      return NextResponse.json({ appointments });
    }

    // 3. Patient's appointments query
    if (patientPhone) {
      const patient = await prisma.user.findUnique({
        where: { phoneNumber: patientPhone },
      });

      if (!patient) return NextResponse.json({ appointments: [] });

      const appointments = await prisma.appointment.findMany({
        where: { patientId: patient.id },
        include: { doctor: true },
        orderBy: { scheduledAt: 'asc' },
      });
      return NextResponse.json({ appointments });
    }

    // Fallback: Return all appointments (for demo dashboard overview)
    const allAppointments = await prisma.appointment.findMany({
      include: { doctor: true, patient: true },
      orderBy: { scheduledAt: 'asc' },
    });

    return NextResponse.json({ appointments: allAppointments });
  } catch (error) {
    console.error('[Appointments GET Error]:', error);
    return NextResponse.json({ error: 'Failed to fetch appointments' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      patientPhone,
      patientName,
      doctorId,
      scheduledAt,
      appointmentType = 'ONLINE',
      chiefComplaint,
    } = body;

    if (!patientPhone || !patientName || !scheduledAt) {
      return NextResponse.json(
        { error: 'Missing required booking details (phone, name, time)' },
        { status: 400 }
      );
    }

    const appointment = await bookAppointment({
      patientPhone,
      patientName,
      doctorId,
      scheduledAt,
      appointmentType,
      chiefComplaint,
      source: 'WEB',
    });

    return NextResponse.json({ success: true, appointment });
  } catch (error: any) {
    console.error('[Appointments POST Error]:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to book appointment' },
      { status: 400 }
    );
  }
}
