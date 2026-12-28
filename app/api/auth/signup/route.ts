import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { verifyFirebasePhone } from '@/lib/auth/verify-request';
import { toAuthPayload } from '@/lib/auth/user-payload';

/**
 * Sign-up: the phone number comes from the Firebase-verified token, so nobody can
 * create or claim an account for a number they have not confirmed by SMS.
 */
export async function POST(req: NextRequest) {
  try {
    const verified = await verifyFirebasePhone(req);
    if (!verified) {
      return NextResponse.json(
        { error: 'Please verify your mobile number before creating an account.' },
        { status: 401 }
      );
    }

    const { name, role = 'PATIENT', username, specialization, clinicAddress } = await req.json();

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    }
    if (role !== 'PATIENT' && role !== 'DOCTOR') {
      return NextResponse.json({ error: 'Invalid account type' }, { status: 400 });
    }

    const phoneNumber = verified.phoneNumber;
    const existing = await prisma.user.findUnique({
      where: { phoneNumber },
      include: { doctorProfile: true },
    });

    if (existing && existing.role !== role) {
      return NextResponse.json(
        {
          error:
            existing.role === 'DOCTOR'
              ? 'This phone number already has a Doctor account. Sign in instead.'
              : 'This phone number already has a Patient account. Sign in instead.',
        },
        { status: 403 }
      );
    }

    const user = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: { name: String(name).trim() },
          include: { doctorProfile: true },
        })
      : await prisma.user.create({
          data: { phoneNumber, name: String(name).trim(), role },
          include: { doctorProfile: true },
        });

    if (role === 'DOCTOR') {
      const profile = user.doctorProfile
        ? await prisma.doctorProfile.update({
            where: { id: user.doctorProfile.id },
            data: {
              fullName: String(name).trim(),
              specialization: specialization?.trim() || user.doctorProfile.specialization,
              clinicAddress: clinicAddress?.trim() || user.doctorProfile.clinicAddress,
            },
          })
        : await prisma.doctorProfile.create({
            data: {
              userId: user.id,
              fullName: String(name).trim(),
              specialization: specialization?.trim() || 'General Medicine & Family Health',
              clinicAddress:
                clinicAddress?.trim() ||
                'Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru',
              consultationFee: 500,
              slotDurationMinutes: 20,
              isOnlineEnabled: true,
              isOfflineEnabled: true,
            },
          });

      const cleanUser = String(username || '')
        .trim()
        .toLowerCase()
        .replace(/^@/, '')
        .replace(/[^a-z0-9_]/g, '');
      if (cleanUser.length >= 3) {
        try {
          await prisma.$executeRaw`UPDATE "DoctorProfile" SET username = ${cleanUser} WHERE id = ${profile.id}`;
          await prisma.$executeRaw`UPDATE "User" SET username = ${cleanUser} WHERE id = ${user.id}`;
        } catch (_) {}
      }
    }

    const fresh = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { doctorProfile: true },
    });

    return NextResponse.json({
      success: true,
      message: 'Account registered successfully',
      user: await toAuthPayload(fresh),
    });
  } catch (error) {
    console.error('[Sign Up Error]:', error);
    return NextResponse.json({ error: 'Failed to complete registration' }, { status: 500 });
  }
}
