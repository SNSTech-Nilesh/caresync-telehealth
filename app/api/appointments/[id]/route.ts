import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { status, doctorNotes } = await req.json();

    const updated = await prisma.appointment.update({
      where: { id },
      data: {
        ...(status && { status }),
        ...(doctorNotes !== undefined && { doctorNotes }),
      },
    });

    return NextResponse.json({ success: true, appointment: updated });
  } catch (error) {
    console.error('[Appointment PATCH Error]:', error);
    return NextResponse.json({ error: 'Failed to update appointment' }, { status: 500 });
  }
}
