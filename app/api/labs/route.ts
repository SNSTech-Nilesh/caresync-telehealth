import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { toIndianE164 } from '@/lib/auth/phone';
import { LAB_SELECT, labView, testList } from '@/lib/lab/server';
import { clean } from '@/lib/chemist/server';

/** The laboratories the clinic sends tests to. Only the doctor sees and changes them. */
export async function GET(req: NextRequest) {
  return handle('Labs GET', async () => {
    await requireUser(req, 'DOCTOR');
    const labs = await prisma.lab.findMany({ select: LAB_SELECT, orderBy: { name: 'asc' } });
    return NextResponse.json({ labs: labs.map(labView) });
  });
}

/** Adds a lab. Its mobile number signs in at the laboratory page with an SMS code. */
export async function POST(req: NextRequest) {
  return handle('Labs POST', async () => {
    await requireUser(req, 'DOCTOR');
    const body = await readJson(req);
    const name = clean(body.name, 100);
    const address = clean(body.address, 200) || null;
    const phone = clean(body.phone, 20) || null;
    const phoneNumber = toIndianE164(String(body.mobile ?? ''));
    const tests = testList(body.tests);
    if (!name) throw new ApiError('Enter the laboratory’s name.');
    if (!phoneNumber) throw new ApiError('Enter a valid 10-digit mobile number for their sign-in.');
    if (!tests.length) throw new ApiError('Choose at least one test this laboratory does.');

    const existing = await prisma.user.findUnique({
      where: { phoneNumber },
      include: { lab: { select: { id: true } }, _count: { select: { appointments: true, bookingRequests: { where: { status: 'OPEN', heldUntil: { gt: new Date() } } } } } },
    });
    if (existing?.lab) throw new ApiError(`${existing.name} already has a laboratory with this number.`);
    if (existing?.role === 'DOCTOR') throw new ApiError('This number belongs to a doctor account.');
    if (existing && existing.role !== 'PATIENT' && existing.role !== 'LAB') throw new ApiError('This number already has staff access. Use a different number.');
    // Switching the role would cut a patient off from their own visits.
    if (existing?._count.appointments) throw new ApiError('This number belongs to a patient with visits. Use a different number.');
    if (existing?._count.bookingRequests) throw new ApiError('This number belongs to a patient who is booking a visit right now.');

    const lab = await prisma.$transaction(async (tx) => {
      const user = existing
        ? await tx.user.update({ where: { id: existing.id }, data: { name, role: 'LAB' }, select: { id: true } })
        : await tx.user.create({ data: { name, phoneNumber, role: 'LAB' }, select: { id: true } });
      return tx.lab.create({
        data: { name, address, phone, userId: user.id, tests: { create: tests.map((testName) => ({ testName })) } },
        select: LAB_SELECT,
      });
    });
    return NextResponse.json({ lab: labView(lab) });
  });
}
