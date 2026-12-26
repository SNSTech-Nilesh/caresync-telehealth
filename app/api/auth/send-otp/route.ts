import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { sendOtpSms } from '@/lib/services/sms-service';

export async function POST(req: NextRequest) {
  try {
    const { phoneNumber, role = 'PATIENT', mode = 'LOGIN' } = await req.json();

    if (!phoneNumber) {
      return NextResponse.json({ error: 'Phone number is required' }, { status: 400 });
    }

    const existingUser = await prisma.user.findUnique({
      where: { phoneNumber },
    });

    if (mode === 'LOGIN' && !existingUser) {
      return NextResponse.json(
        {
          error: 'No account found for this phone number. Please register first.',
          userNotFound: true,
        },
        { status: 404 }
      );
    }

    if (mode === 'SIGNUP' && existingUser) {
      return NextResponse.json(
        {
          error: 'An account with this phone number already exists. Please sign in.',
          userExists: true,
        },
        { status: 409 }
      );
    }

    if (existingUser && existingUser.role !== role) {
      return NextResponse.json(
        {
          error:
            existingUser.role === 'DOCTOR'
              ? 'This phone number is registered as a Doctor account and cannot be used as a Patient.'
              : 'This phone number is registered as a Patient account and cannot be used as a Doctor.',
        },
        { status: 403 }
      );
    }

    // Generate 6-digit OTP (use 123456 for easy dev/demo, or random)
    const isDev = process.env.NODE_ENV !== 'production';
    const otp = isDev ? '123456' : Math.floor(100000 + Math.random() * 900000).toString();

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Store in database
    await prisma.otpVerification.create({
      data: {
        phoneNumber,
        otp,
        role,
        expiresAt,
      },
    });

    // Send SMS
    await sendOtpSms(phoneNumber, otp);

    return NextResponse.json({
      success: true,
      message: `OTP sent successfully to ${phoneNumber}`,
      // In dev mode, return OTP in response for zero-friction demo testing!
      devOtp: isDev ? otp : undefined,
    });
  } catch (error) {
    console.error('[Send OTP Error]:', error);
    return NextResponse.json({ error: 'Failed to send OTP' }, { status: 500 });
  }
}
