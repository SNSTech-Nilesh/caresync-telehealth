import { NextRequest, NextResponse } from 'next/server';
import { checkInAppointment } from '@/lib/services/booking-service';

export async function POST(req: NextRequest) {
  try {
    const { appointmentId, bookingCode } = await req.json();

    const appointment = await checkInAppointment({
      appointmentId,
      bookingCode,
    });

    return NextResponse.json({ success: true, appointment });
  } catch (error: any) {
    console.error('[Check-In POST Error]:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to check in patient' },
      { status: 400 }
    );
  }
}
