import { NextRequest, NextResponse } from 'next/server';
import { ApiError, readJson, requireDoctor } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { summarizeMeetConversation } from '@/lib/ai/meet-summarizer';
import { fetchGoogleMeetTranscript } from '@/lib/services/gmeet-service';
import { notifyWhatsAppPatientSummary } from '@/lib/services/whatsapp-notify';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { doctor } = await requireDoctor(req);

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: true,
        doctor: true,
      },
    });

    if (!appointment || appointment.doctorId !== doctor.id) {
      return NextResponse.json({ error: 'Appointment not found.' }, { status: 404 });
    }

    if (appointment.status === 'CANCELLED' || appointment.status === 'NO_SHOW') {
      throw new ApiError('This visit was cancelled or missed, so it cannot be summarised.');
    }

    let transcript = '';
    let audioBuffer: Buffer | undefined;
    let mimeType = 'audio/webm';
    let saveAndComplete = false;
    let fetchFromMeet = false;

    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const rawTranscript = formData.get('transcript');
      if (typeof rawTranscript === 'string') {
        transcript = rawTranscript;
      }
      saveAndComplete = formData.get('saveAndComplete') === 'true';

      const audioFile = formData.get('audio');
      if (audioFile && audioFile instanceof File && audioFile.size > 0) {
        const arrayBuffer = await audioFile.arrayBuffer();
        audioBuffer = Buffer.from(arrayBuffer);
        mimeType = audioFile.type || 'audio/webm';
      }
    } else {
      const body = await readJson(req);
      transcript = typeof body.transcript === 'string' ? body.transcript : '';
      saveAndComplete = Boolean(body.saveAndComplete);
      fetchFromMeet = Boolean(body.fetchFromMeet);
    }

    // If requested (or no manual transcript/audio provided), fetch directly from Google Meet REST API
    if (fetchFromMeet || (!transcript.trim() && !audioBuffer)) {
      const meetResult = await fetchGoogleMeetTranscript(appointment.meetLink);
      if (!meetResult.ok || !meetResult.transcript) {
        return NextResponse.json(
          {
            error: meetResult.error || 'Could not fetch Google Meet transcript.',
            reason: meetResult.reason,
          },
          { status: 422 }
        );
      }
      transcript = meetResult.transcript;
    }

    const patientName = appointment.bookedForName || appointment.patient?.name || 'Patient';
    const doctorName = appointment.doctor?.fullName || 'Dr. Priya Sharma, MD';

    const result = await summarizeMeetConversation({
      transcript,
      audioBuffer,
      mimeType,
      patientName,
      doctorName,
      chiefComplaint: appointment.chiefComplaint,
      appointmentType: appointment.appointmentType,
    });

    let updatedAppointment = appointment;
    let whatsappNotified = false;

    if (saveAndComplete) {
      const { count } = await prisma.appointment.updateMany({
        where: { id, status: { notIn: ['CANCELLED', 'NO_SHOW'] } },
        data: { doctorNotes: result.summary, status: 'COMPLETED' },
      });
      if (!count) throw new ApiError('This visit was cancelled or missed, so it cannot be completed.', 409);
      updatedAppointment = await prisma.appointment.findUniqueOrThrow({ where: { id }, include: { patient: true, doctor: true } });
      whatsappNotified = await notifyWhatsAppPatientSummary(updatedAppointment);
    }

    return NextResponse.json({
      success: true,
      summary: result.summary,
      transcript: result.transcript,
      appointment: updatedAppointment,
      whatsappNotified,
    });
  } catch (error: unknown) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[Summarize Meet POST Error]:', error);
    return NextResponse.json(
      { error: error instanceof Error && error.message ? error.message : 'Failed to summarize consultation conversation.' },
      { status: 500 }
    );
  }
}
