import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getPrimaryDoctor } from '@/lib/services/booking-service';
import type { Prisma } from '@prisma/client';

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const userId = searchParams.get('userId');
    const usernameParam = searchParams.get('username')?.toLowerCase().replace(/^@/, '');

    let doctor: Prisma.DoctorProfileGetPayload<{ include: { user: true } }> | null = null;

    if (usernameParam) {
      try {
        const rawRes = await prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM "DoctorProfile" WHERE username = ${usernameParam} LIMIT 1
        `;
        if (rawRes?.[0]?.id) {
          doctor = await prisma.doctorProfile.findUnique({
            where: { id: rawRes[0].id },
            include: { user: true },
          });
        }
      } catch (_) {}
    }

    if (!doctor) {
      doctor = userId
        ? await prisma.doctorProfile.findUnique({
            where: { userId },
            include: { user: true },
          })
        : await getPrimaryDoctor({ user: true });
    }

    // A specific userId that matches nothing is a 404, not a silent fallback to another doctor.
    if (!doctor && userId) {
      return NextResponse.json({ error: 'Doctor profile not found' }, { status: 404 });
    }

    if (!doctor) {
      // Find or create default doctor profile
      let user = await prisma.user.findFirst({
        where: { role: 'DOCTOR' },
        include: { doctorProfile: true },
      });

      if (!user) {
        user = await prisma.user.create({
          data: {
            phoneNumber: '+919876543210',
            name: 'Dr. Priya Sharma, MD',
            role: 'DOCTOR',
          },
          include: { doctorProfile: true },
        });
      }

      if (!user.doctorProfile) {
        doctor = await prisma.doctorProfile.create({
          data: {
            userId: user.id,
            fullName: user.name,
            specialization: 'Cardiology & General Medicine',
            bio: 'Senior Consultant with 12+ years experience in preventive cardiology, hypertension, and patient-first telemedicine.',
            consultationFee: 500,
            slotDurationMinutes: 20,
            clinicAddress: 'Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru',
            isOnlineEnabled: true,
            isOfflineEnabled: true,
          },
          include: { user: true },
        });
      } else {
        doctor = await prisma.doctorProfile.findUnique({
          where: { id: user.doctorProfile.id },
          include: { user: true },
        });
      }
    }

    if (!doctor) {
      return NextResponse.json({ error: 'Doctor profile not found' }, { status: 404 });
    }

    // Fetch persistent username
    let username = 'drpriyasharma';
    try {
      const rawRes = await prisma.$queryRaw<{ username: string | null }[]>`
        SELECT username FROM "DoctorProfile" WHERE id = ${doctor.id} LIMIT 1
      `;
      if (rawRes?.[0]?.username) {
        username = rawRes[0].username;
      }
    } catch (_) {}

    return NextResponse.json({
      success: true,
      profile: {
        id: doctor.id,
        userId: doctor.userId,
        fullName: doctor.fullName,
        username,
        specialization: doctor.specialization,
        bio: doctor.bio || '',
        consultationFee: doctor.consultationFee,
        slotDurationMinutes: doctor.slotDurationMinutes,
        clinicAddress: doctor.clinicAddress,
        isOnlineEnabled: doctor.isOnlineEnabled,
        isOfflineEnabled: doctor.isOfflineEnabled,
        googleCalendarEmail: doctor.googleCalendarEmail || '',
        phoneNumber: doctor.user?.phoneNumber || '+919876543210',
      },
    });
  } catch (error) {
    console.error('[Doctor Profile GET Error]:', error);
    return NextResponse.json({ error: 'Failed to fetch doctor profile' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      id,
      userId,
      username,
      fullName,
      specialization,
      bio,
      consultationFee,
      clinicAddress,
      isOnlineEnabled,
      isOfflineEnabled,
    } = body;

    let targetDoctorId = id;
    if (!targetDoctorId && userId) {
      const doc = await prisma.doctorProfile.findUnique({ where: { userId } });
      if (doc) targetDoctorId = doc.id;
    }

    if (!targetDoctorId) {
      const firstDoc = await getPrimaryDoctor();
      if (firstDoc) targetDoctorId = firstDoc.id;
    }

    if (!targetDoctorId) {
      return NextResponse.json({ error: 'Doctor profile not found' }, { status: 404 });
    }

    // 1. Sanitize and validate username if provided
    let cleanUsername: string | undefined = undefined;
    if (username !== undefined) {
      cleanUsername = username
        .trim()
        .toLowerCase()
        .replace(/^@/, '')
        .replace(/[^a-z0-9_]/g, '');

      if (!cleanUsername || cleanUsername.length < 3) {
        return NextResponse.json(
          { error: 'Username must be at least 3 alphanumeric characters' },
          { status: 400 }
        );
      }

      // Check for collisions with other doctors
      const existing = await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM "DoctorProfile" WHERE username = ${cleanUsername} AND id != ${targetDoctorId} LIMIT 1
      `;
      if (existing && existing.length > 0) {
        return NextResponse.json(
          { error: `The username @${cleanUsername} is already taken by another physician.` },
          { status: 400 }
        );
      }

      // Persist username in Supabase
      await prisma.$executeRaw`
        UPDATE "DoctorProfile" SET username = ${cleanUsername} WHERE id = ${targetDoctorId}
      `;
    }

    // 2. Update core profile fields
    const updated = await prisma.doctorProfile.update({
      where: { id: targetDoctorId },
      data: {
        ...(fullName ? { fullName: fullName.trim() } : {}),
        ...(specialization ? { specialization: specialization.trim() } : {}),
        ...(bio !== undefined ? { bio: bio.trim() } : {}),
        ...(consultationFee !== undefined ? { consultationFee: Number(consultationFee) || 500 } : {}),
        ...(clinicAddress ? { clinicAddress: clinicAddress.trim() } : {}),
        ...(isOnlineEnabled !== undefined ? { isOnlineEnabled: Boolean(isOnlineEnabled) } : {}),
        ...(isOfflineEnabled !== undefined ? { isOfflineEnabled: Boolean(isOfflineEnabled) } : {}),
      },
      include: { user: true },
    });

    // Also update User name if fullName was changed
    if (fullName && updated.userId) {
      await prisma.user.update({
        where: { id: updated.userId },
        data: { name: fullName.trim() },
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Profile updated successfully',
      profile: {
        id: updated.id,
        userId: updated.userId,
        fullName: updated.fullName,
        username: cleanUsername || username,
        specialization: updated.specialization,
        bio: updated.bio,
        consultationFee: updated.consultationFee,
        slotDurationMinutes: updated.slotDurationMinutes,
        clinicAddress: updated.clinicAddress,
        isOnlineEnabled: updated.isOnlineEnabled,
        isOfflineEnabled: updated.isOfflineEnabled,
        phoneNumber: updated.user?.phoneNumber,
      },
    });
  } catch (error) {
    console.error('[Doctor Profile PATCH Error]:', error);
    return NextResponse.json({ error: 'Failed to update doctor profile' }, { status: 500 });
  }
}
