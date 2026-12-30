import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { LAB_SELECT, labView, testList } from '@/lib/lab/server';
import { clean } from '@/lib/chemist/server';

/** Changes a lab's details or the tests it does. Sent tests keep their lab even if it stops doing them. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Lab PATCH', async () => {
    await requireUser(req, 'DOCTOR');
    const { id } = await params;
    const body = await readJson(req);
    const data: { name?: string; address?: string | null; phone?: string | null } = {};
    if ('name' in body) {
      data.name = clean(body.name, 100);
      if (!data.name) throw new ApiError('Enter the laboratory’s name.');
    }
    if ('address' in body) data.address = clean(body.address, 200) || null;
    if ('phone' in body) data.phone = clean(body.phone, 20) || null;
    const tests = 'tests' in body ? testList(body.tests) : null;
    if (tests && !tests.length) throw new ApiError('Choose at least one test this laboratory does.');

    const lab = await prisma.$transaction(async (tx) => {
      const found = await tx.lab.findUnique({ where: { id }, select: { id: true } });
      if (!found) throw new ApiError('Laboratory not found.', 404);
      if (tests) {
        await tx.labTest.deleteMany({ where: { labId: id } });
        await tx.labTest.createMany({ data: tests.map((testName) => ({ labId: id, testName })) });
      }
      if (Object.keys(data).length) {
        await tx.lab.update({ where: { id }, data });
      }
      return tx.lab.findUniqueOrThrow({ where: { id }, select: LAB_SELECT });
    });
    return NextResponse.json({ lab: labView(lab) });
  });
}

/** Removes a lab that has never been sent a test. Its sign-in becomes a patient account again. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Lab DELETE', async () => {
    await requireUser(req, 'DOCTOR');
    const { id } = await params;
    const lab = await prisma.lab.findUnique({ where: { id }, select: { id: true, userId: true, _count: { select: { orders: true } } } });
    if (!lab) throw new ApiError('Laboratory not found.', 404);
    if (lab._count.orders) {
      throw new ApiError('Tests have already been sent to this laboratory, so it cannot be removed. Keep it, and send new tests elsewhere.', 409);
    }
    await prisma.$transaction(async (tx) => {
      await tx.lab.delete({ where: { id } });
      if (lab.userId) await tx.user.updateMany({ where: { id: lab.userId, role: 'LAB' }, data: { role: 'PATIENT' } });
    });
    return NextResponse.json({ success: true });
  });
}
