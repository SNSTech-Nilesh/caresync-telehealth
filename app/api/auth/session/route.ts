import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { verifyFirebasePhone } from '@/lib/auth/verify-request';
import { toAuthPayload } from '@/lib/auth/user-payload';

/**
 * Sign-in: the client has already confirmed the SMS code with Firebase.
 * We check the Firebase ID token and return the matching CareSync account.
 */
export async function POST(req: NextRequest) {
  try {
    const verified = await verifyFirebasePhone(req);
    if (!verified) {
      return NextResponse.json({ error: 'Your sign-in session is invalid. Please try again.' }, { status: 401 });
    }

    const { role = 'PATIENT' } = await req.json().catch(() => ({}));

    const user = await prisma.user.findUnique({
      where: { phoneNumber: verified.phoneNumber },
      include: { doctorProfile: true },
    });

    if (!user) {
      return NextResponse.json(
        {
          error: 'No account found for this phone number. Please create an account first.',
          userNotFound: true,
          registrationRequired: true,
        },
        { status: 404 }
      );
    }

    if (user.role !== role) {
      return NextResponse.json(
        {
          error:
            user.role === 'DOCTOR'
              ? 'This phone number is registered as a Doctor account. Switch to the Doctor tab to sign in.'
              : 'This phone number is registered as a Patient account. Switch to the Patient tab to sign in.',
        },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, user: await toAuthPayload(user) });
  } catch (error) {
    console.error('[Auth Session Error]:', error);
    return NextResponse.json({ error: 'Failed to sign in' }, { status: 500 });
  }
}
