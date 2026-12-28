import { NextRequest, NextResponse } from 'next/server';
import { requireUser, handle } from '@/lib/auth/session';
import { checkInAppointment } from '@/lib/services/booking-service';

export async function POST(req: NextRequest) {
  return handle('Check-in', async () => {
    await requireUser(req, 'RECEPTIONIST', 'DOCTOR');
    const { appointmentId, bookingCode } = await req.json();
    const appointment = await checkInAppointment({ appointmentId, bookingCode });
    return NextResponse.json({ success: true, appointment: { id: appointment.id, tokenNumber: appointment.tokenNumber } });
  });
}
