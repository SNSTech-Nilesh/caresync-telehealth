import { NextRequest, NextResponse } from 'next/server';
import { checkInAppointment, BookingError } from '@/lib/services/booking-service';

export async function POST(req: NextRequest) {
  try {
    const { appointmentId, bookingCode } = await req.json();

    const appointment = await checkInAppointment({
      appointmentId,
      bookingCode,
    });

    return NextResponse.json({ success: true, appointment });
  } catch (error: unknown) {
    console.error('[Check-In POST Error]:', error);
    if (error instanceof BookingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: 'Failed to check in patient' }, { status: 500 });
  }
}
