import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getPrimaryDoctor } from '@/lib/services/booking-service';
import { ApiError, handle, requireUser } from '@/lib/auth/session';
import { getPublicDoctor } from '@/lib/services/doctor-service';

/** Public details of the clinic's doctor. Contact details for the account itself are not included. */
export async function GET() {
  return handle('Doctor profile GET', async () => {
    const profile = await getPublicDoctor();
    if (!profile) throw new ApiError('Doctor profile not found.', 404);
    return NextResponse.json({ success: true, profile });
  });
}

export async function PATCH(req: NextRequest) {
  return handle('Doctor profile PATCH', async () => {
    const user = await requireUser(req, 'DOCTOR', 'RECEPTIONIST');
    const target = user.doctorProfile ?? (user.role === 'RECEPTIONIST' ? await getPrimaryDoctor() : null);
    if (!target) throw new ApiError('Doctor profile not found.', 404);
    const body = await req.json();

    // Reception can pause bookings; everything else belongs to the doctor.
    const data: Record<string, unknown> = {};
    if (typeof body.isOnlineEnabled === 'boolean') data.isOnlineEnabled = body.isOnlineEnabled;
    if (typeof body.isOfflineEnabled === 'boolean') data.isOfflineEnabled = body.isOfflineEnabled;

    if (user.role === 'DOCTOR') {
      for (const key of ['fullName', 'specialization', 'clinicAddress'] as const) {
        if (body[key] === undefined) continue;
        const value = String(body[key]).trim().slice(0, 300);
        if (!value) throw new ApiError('Name, speciality and clinic address cannot be empty.');
        data[key] = value;
      }
      for (const key of ['qualifications', 'registrationNumber', 'clinicName', 'clinicPhone', 'bio'] as const) {
        if (body[key] !== undefined) data[key] = String(body[key] ?? '').trim().slice(0, 1000) || null;
      }
      if (body.consultationFee !== undefined) {
        const fee = Number(body.consultationFee);
        if (!Number.isInteger(fee) || fee < 0 || fee > 1_000_000) throw new ApiError('Enter a valid consultation fee.');
        data.consultationFee = fee;
      }
    }

    await prisma.doctorProfile.update({ where: { id: target.id }, data });
    if (typeof data.fullName === 'string') {
      await prisma.user.update({ where: { id: target.userId }, data: { name: data.fullName } });
    }
    return NextResponse.json({ success: true, profile: await getPublicDoctor() });
  });
}
