import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export async function POST(req: NextRequest) {
  try {
    const {
      name,
      phoneNumber,
      role = 'PATIENT',
      username,
      specialization,
      clinicAddress,
    } = await req.json();

    if (!name || !phoneNumber) {
      return NextResponse.json(
        { error: 'Full name and phone number are required' },
        { status: 400 }
      );
    }

    const formattedPhone = phoneNumber.startsWith('+91')
      ? phoneNumber
      : `+91${phoneNumber.replace(/\D/g, '').slice(-10)}`;

    if (formattedPhone.length < 13) {
      return NextResponse.json(
        { error: 'Please provide a valid 10-digit mobile number' },
        { status: 400 }
      );
    }

    // Check if user already exists
    let user = await prisma.user.findUnique({
      where: { phoneNumber: formattedPhone },
      include: { doctorProfile: true },
    });

    if (user) {
      // Update existing user's name and role if requested
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          name: name.trim(),
          role,
        },
        include: { doctorProfile: true },
      });
    } else {
      // Create new user
      user = await prisma.user.create({
        data: {
          phoneNumber: formattedPhone,
          name: name.trim(),
          role,
        },
        include: { doctorProfile: true },
      });
    }

    let doctorId: string | undefined = undefined;

    // If DOCTOR, create or update DoctorProfile
    if (role === 'DOCTOR') {
      let doctorProfile = await prisma.doctorProfile.findUnique({
        where: { userId: user.id },
      });

      if (!doctorProfile) {
        doctorProfile = await prisma.doctorProfile.create({
          data: {
            userId: user.id,
            fullName: name.trim(),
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
      } else {
        doctorProfile = await prisma.doctorProfile.update({
          where: { id: doctorProfile.id },
          data: {
            fullName: name.trim(),
            specialization: specialization?.trim() || doctorProfile.specialization,
            clinicAddress: clinicAddress?.trim() || doctorProfile.clinicAddress,
          },
        });
      }

      doctorId = doctorProfile.id;

      // Set username if provided
      if (username) {
        const cleanUser = username
          .trim()
          .toLowerCase()
          .replace(/^@/, '')
          .replace(/[^a-z0-9_]/g, '');

        if (cleanUser.length >= 3) {
          try {
            await prisma.$executeRaw`
              UPDATE "DoctorProfile" SET username = ${cleanUser} WHERE id = ${doctorProfile.id}
            `;
            await prisma.$executeRaw`
              UPDATE "User" SET username = ${cleanUser} WHERE id = ${user.id}
            `;
          } catch (_) {}
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Account registered successfully',
      user: {
        id: user.id,
        phoneNumber: user.phoneNumber,
        name: user.name,
        role: user.role,
        username: username?.replace(/^@/, '') || undefined,
        doctorId,
      },
    });
  } catch (error) {
    console.error('[Sign Up Error]:', error);
    return NextResponse.json({ error: 'Failed to complete registration' }, { status: 500 });
  }
}
