import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { verifyFirebasePhone } from '@/lib/auth/verify-request';
import { ApiError, readJson, withSession } from '@/lib/auth/session';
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

    const { name, role = 'PATIENT' } = await readJson(req);

    const fullName = typeof name === 'string' ? name.trim().slice(0, 100) : '';
    if (!fullName) {
      return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    }
    // Public sign-up is for patients only. Doctor and reception accounts are created by the clinic.
    if (role !== 'PATIENT') {
      return NextResponse.json(
        { error: 'Staff accounts are created by the clinic. Please contact the front desk.' },
        { status: 403 }
      );
    }

    const phoneNumber = verified.phoneNumber;
    const existing = await prisma.user.findUnique({
      where: { phoneNumber },
    });

    if (existing && existing.role !== role) {
      return NextResponse.json(
        {
          error: 'This number belongs to a clinic staff account and cannot be used on the patient website.',
        },
        { status: 403 }
      );
    }

    // An upsert, so pressing the button twice still makes one account.
    const { id } = await prisma.user.upsert({
      where: { phoneNumber },
      create: { phoneNumber, name: fullName, role },
      update: { name: fullName },
    });
    const fresh = await prisma.user.findUniqueOrThrow({ where: { id }, include: { doctorProfile: true } });

    return await withSession(NextResponse.json({ success: true, user: toAuthPayload(fresh) }), fresh.id);
  } catch (error) {
    if (error instanceof ApiError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('[Sign Up Error]:', error);
    return NextResponse.json({ error: 'Failed to complete registration' }, { status: 500 });
  }
}
