import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { verifyFirebasePhone } from '@/lib/auth/verify-request';
import { readJson, withSession } from '@/lib/auth/session';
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

    const { role = 'PATIENT' } = await readJson(req).catch(() => ({}) as Record<string, unknown>);
    if (role !== 'PATIENT' && role !== 'DOCTOR' && role !== 'RECEPTIONIST' && role !== 'CHEMIST' && role !== 'LAB') {
      return NextResponse.json({ error: 'Invalid account type' }, { status: 400 });
    }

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
              ? 'This number belongs to a doctor account. Please sign in at the doctor console.'
              : user.role === 'RECEPTIONIST'
              ? 'This number belongs to a reception account. Please sign in at the reception desk.'
              : user.role === 'CHEMIST'
              ? 'This number belongs to a chemist account. Please sign in at the chemist counter.'
              : user.role === 'LAB'
              ? 'This number belongs to a laboratory account. Please sign in at the laboratory page.'
              : 'This number belongs to a patient account. Please sign in on the patient website.',
        },
        { status: 403 }
      );
    }

    return await withSession(NextResponse.json({ success: true, user: toAuthPayload(user) }), user.id);
  } catch (error) {
    console.error('[Auth Session Error]:', error);
    return NextResponse.json({ error: 'Failed to sign in' }, { status: 500 });
  }
}
