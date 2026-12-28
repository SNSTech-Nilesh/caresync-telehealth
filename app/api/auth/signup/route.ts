import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { verifyFirebasePhone } from '@/lib/auth/verify-request';
import { withSession } from '@/lib/auth/session';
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

    const { name, role = 'PATIENT' } = await req.json();

    if (!name || !String(name).trim()) {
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
      include: { doctorProfile: true },
    });

    if (existing && existing.role !== role) {
      return NextResponse.json(
        {
          error: 'This number belongs to a clinic staff account and cannot be used on the patient website.',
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

    const fresh = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { doctorProfile: true },
    });

    return await withSession(NextResponse.json({ success: true, user: await toAuthPayload(fresh) }), fresh.id);
  } catch (error) {
    console.error('[Sign Up Error]:', error);
    return NextResponse.json({ error: 'Failed to complete registration' }, { status: 500 });
  }
}
