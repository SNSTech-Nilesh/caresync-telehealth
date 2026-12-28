import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { notifyWhatsAppPatientSummary } from '@/lib/services/whatsapp-notify';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const {
      status,
      doctorNotes,
      gender,
      dateOfBirth,
      bloodPressure,
      heartRate,
      oxygenSaturation,
      bodyTemperature,
      respiratoryRate,
      height,
      weight,
    } = await req.json();

    const updated = await prisma.appointment.update({
      where: { id },
      data: {
        ...(status && { status }),
        ...(doctorNotes !== undefined && { doctorNotes }),
        ...(gender !== undefined && { gender }),
        ...(dateOfBirth !== undefined && { dateOfBirth }),
        ...(bloodPressure !== undefined && { bloodPressure }),
        ...(heartRate !== undefined && { heartRate }),
        ...(oxygenSaturation !== undefined && { oxygenSaturation }),
        ...(bodyTemperature !== undefined && { bodyTemperature }),
        ...(respiratoryRate !== undefined && { respiratoryRate }),
        ...(height !== undefined && { height }),
        ...(weight !== undefined && { weight }),
      },
      include: {
        patient: true,
        doctor: true,
      },
    });

    // Send clinical notes & basic info to WhatsApp patient ONLY when marked COMPLETED
    const whatsappNotified =
      status === 'COMPLETED' ? await notifyWhatsAppPatientSummary(updated) : false;

    return NextResponse.json({ success: true, appointment: updated, whatsappNotified });
  } catch (error) {
    console.error('[Appointment PATCH Error]:', error);
    // Prisma P2025 = record to update not found
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Failed to update appointment' }, { status: 500 });
  }
}
