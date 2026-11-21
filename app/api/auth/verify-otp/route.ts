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

    if (!user) {
      const defaultPatientName = phoneNumber.includes('9876500001') ? 'Nilesh Gaur' : 'Patient';
      user = await prisma.user.create({
        data: {
          phoneNumber,
          name: name || (role === 'DOCTOR' ? 'Dr. Priya Sharma, MD' : defaultPatientName),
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
        const rawRes = await prisma.$queryRaw<any[]>`
          SELECT username FROM DoctorProfile WHERE id = ${user.doctorProfile.id} LIMIT 1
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
