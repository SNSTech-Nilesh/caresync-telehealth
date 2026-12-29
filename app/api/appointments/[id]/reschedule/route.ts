import { NextRequest, NextResponse } from 'next/server';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { rescheduleVisit } from '@/lib/services/reschedule-service';

type Ctx = { params: Promise<{ id: string }> };

/** A patient moves their own booked visit to another time, or to a video call or the clinic. */
export async function POST(req: NextRequest, { params }: Ctx) {
  return handle('Visit reschedule', async () => {
    const user = await requireUser(req, 'PATIENT');
    const { id } = await params;
    const body = await readJson(req);
    const type = body.appointmentType;
    if (type !== undefined && type !== 'ONLINE' && type !== 'OFFLINE') throw new ApiError('Choose a video call or a clinic visit.');
    if (body.scheduledAt !== undefined && typeof body.scheduledAt !== 'string') throw new ApiError('Choose a time.');
    const result = await rescheduleVisit({ visitId: id, patientId: user.id, scheduledAt: body.scheduledAt, appointmentType: type });
    return NextResponse.json({ success: true, ...result });
  });
}
