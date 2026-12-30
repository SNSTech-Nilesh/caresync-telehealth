import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { labOf } from '@/lib/lab/server';
import { clean } from '@/lib/chemist/server';

/** The laboratory's own details, as doctors and reception see them. */
export async function GET(req: NextRequest) {
  return handle('Lab profile GET', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await prisma.lab.findUniqueOrThrow({
      where: { id: (await labOf(user.id)).id },
      select: { name: true, address: true, phone: true, user: { select: { phoneNumber: true } } },
    });
    return NextResponse.json({ profile: { name: lab.name, address: lab.address, phone: lab.phone, mobile: lab.user?.phoneNumber ?? null } });
  });
}

export async function PATCH(req: NextRequest) {
  return handle('Lab profile PATCH', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await labOf(user.id);
    const body = await readJson(req);
    const name = clean(body.name, 100);
    if (!name) throw new ApiError('Enter the laboratory’s name.');
    await prisma.lab.update({
      where: { id: lab.id },
      data: { name, address: clean(body.address, 200) || null, phone: clean(body.phone, 20) || null },
    });
    await prisma.user.update({ where: { id: user.id }, data: { name } });
    return NextResponse.json({ success: true });
  });
}
