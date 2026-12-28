import { NextRequest, NextResponse } from 'next/server';
import { getDoctorAvailableSlots, bookAppointment } from '@/lib/services/booking-service';
import { errorMessage } from '@/lib/utils/errors';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const message = body.message;

    if (message?.type === 'tool-calls') {
      const toolCall = message.toolCalls?.[0];
      const functionName = toolCall?.function?.name;
      const parameters = toolCall?.function?.arguments || {};

      let result: Record<string, unknown> = { status: 'success' };

      if (functionName === 'getAvailableSlots') {
        const slots = await getDoctorAvailableSlots({
          date: parameters.date || new Date().toISOString().split('T')[0],
          appointmentType: parameters.appointmentType || 'ONLINE',
        });
        result = { slots: slots.filter((s) => s.available) };
      } else if (functionName === 'bookConsultation') {
        const appointment = await bookAppointment({
          patientName: parameters.patientName || 'Patient',
          patientPhone: parameters.patientPhone || '+919876543210',
          scheduledAt: parameters.scheduledAt,
          appointmentType: parameters.appointmentType || 'ONLINE',
          chiefComplaint: parameters.symptoms || parameters.chiefComplaint || 'Consultation request',
          source: 'WEB',
        });
        result = { appointment, success: true };
      }

      return NextResponse.json({
        results: [
          {
            toolCallId: toolCall?.id,
            result: JSON.stringify(result),
          },
        ],
      });
    }

    return NextResponse.json({ received: true });
  } catch (error: unknown) {
    console.error('Voice tools error:', error);
    return NextResponse.json({ error: errorMessage(error, 'Voice tool failed') }, { status: 500 });
  }
}

