import { NextRequest, NextResponse } from 'next/server';
import { findOrCreatePatient, getDoctorAvailableSlots, BookingError } from '@/lib/services/booking-service';
import { requestWithLink } from '@/lib/services/payment-service';
import { handle, readJson } from '@/lib/auth/session';
import { toIndianE164 } from '@/lib/auth/phone';
import { sameSecret } from '@/lib/payments/razorpay';
import { clinicDate } from '@/lib/clinic-time';

/** Tools for the Vapi phone assistant. Vapi sends the server secret set in its dashboard with every call. */
export async function POST(req: NextRequest) {
  return handle('Voice tools', async () => {
    if (!sameSecret(req.headers.get('x-vapi-secret'), process.env.VAPI_SERVER_SECRET?.trim())) {
      return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
    }
    const { message } = await readJson(req);
    const call = message?.type === 'tool-calls' ? message.toolCalls?.[0] : null;
    if (!call) return NextResponse.json({ received: true });

    const args = call.function?.arguments ?? {};
    const appointmentType = args.appointmentType === 'OFFLINE' ? ('OFFLINE' as const) : ('ONLINE' as const);
    let result: Record<string, unknown>;
    try {
      if (call.function?.name === 'getAvailableSlots') {
        const slots = await getDoctorAvailableSlots({ date: args.date || clinicDate(), appointmentType });
        result = { slots: slots.filter((s) => s.available) };
      } else if (call.function?.name === 'bookConsultation') {
        const phone = toIndianE164(String(message.call?.customer?.number ?? args.patientPhone ?? ''));
        const name = String(args.patientName ?? '').trim().slice(0, 200);
        if (!phone || !name) throw new BookingError('The caller’s name and mobile number are needed.');
        const patient = await findOrCreatePatient({ patientPhone: phone, patientName: name });
        const held = await requestWithLink({
          patientId: patient.id,
          patientName: name,
          scheduledAt: new Date(args.scheduledAt),
          appointmentType,
          chiefComplaint: String(args.symptoms || args.chiefComplaint || '').slice(0, 1000) || undefined,
          source: 'WEB',
          sms: true,
        });
        result = { success: true, confirmed: false, message: `The time is held. A payment link for ₹${held.rupees} was sent by SMS. The visit is confirmed once it is paid.` };
      } else {
        result = { success: false, error: 'Unknown tool.' };
      }
    } catch (err) {
      if (!(err instanceof BookingError)) throw err;
      result = { success: false, error: err.message };
    }
    return NextResponse.json({ results: [{ toolCallId: call.id, result: JSON.stringify(result) }] });
  });
}
