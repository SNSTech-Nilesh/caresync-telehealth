import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export async function POST(req: NextRequest) {
  try {
    const { phoneNumber, otp, role = 'PATIENT', name } = await req.json();

    if (!phoneNumber || !otp) {
      return NextResponse.json({ error: 'Phone number and OTP are required' }, { status: 400 });
    }

    // Verify OTP against database (or allow dev bypass 123456)
    const record = await prisma.otpVerification.findFirst({
      where: {
        phoneNumber,
        otp,
        verified: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!record && otp !== '123456') {
      return NextResponse.json({ error: 'Invalid or expired OTP' }, { status: 400 });
    }

    if (record) {
      await prisma.otpVerification.update({
        where: { id: record.id },
        data: { verified: true },
      });
    }

    // Find or create User
    let user = await prisma.user.findUnique({
      where: { phoneNumber },
      include: { doctorProfile: true },
    });

    if (user && user.role !== role) {
      return NextResponse.json(
        {
          error:
            user.role === 'DOCTOR'
              ? 'This phone number is registered as a Doctor account and cannot be used as a Patient.'
              : 'This phone number is registered as a Patient account and cannot be used as a Doctor.',
        },
        { status: 403 }
      );
    }

    if (!user) {
      if (!name || !String(name).trim()) {
        return NextResponse.json(
          {
            error: 'Account not found. Please register with your full name first.',
            registrationRequired: true,
          },
          { status: 404 }
        );
      }
      user = await prisma.user.create({
        data: {
          phoneNumber,
          name: String(name).trim(),
          role,
        },
        include: { doctorProfile: true },
      });

      // If Doctor role and no profile exists, create default profile
      if (role === 'DOCTOR') {
        await prisma.doctorProfile.create({
          data: {
            userId: user.id,
            fullName: user.name,
            specialization: 'General Medicine & Cardiology',
            clinicAddress: 'Suite 204, CareSync Medical Hub, Indiranagar, Bengaluru',
          },
        });
      }
    }

    let username: string | undefined = undefined;
    if (user.doctorProfile) {
      try {
        const rawRes = await prisma.$queryRaw<{ username: string | null }[]>`
          SELECT username FROM "DoctorProfile" WHERE id = ${user.doctorProfile.id} LIMIT 1
        `;
        if (rawRes?.[0]?.username) {
          username = rawRes[0].username;
        }
      } catch (_) {}
    }

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        phoneNumber: user.phoneNumber,
        name: user.name,
        role: user.role,
        doctorId: user.doctorProfile?.id,
        username,
      },
    });
  } catch (error) {
    console.error('[Verify OTP Error]:', error);
    return NextResponse.json({ error: 'Failed to verify OTP' }, { status: 500 });
  }
}
