import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { labOf } from '@/lib/lab/server';
import { parseRupees, parseHours } from '@/lib/lab/money';

/** Changes what the lab charges or how long a test takes. Tests already sent keep the price they were sent at. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Lab test PATCH', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await labOf(user.id);
    const { id } = await params;
    const body = await readJson(req);
    const test = await prisma.labTest.findUnique({ where: { id }, select: { labId: true } });
    if (!test || test.labId !== lab.id) throw new ApiError('Test not found.', 404);
    const data: { price?: number | null; turnaroundHours?: number | null } = {};
    if ('price' in body) data.price = parseRupees(body.price);
    if ('turnaroundHours' in body) data.turnaroundHours = parseHours(body.turnaroundHours);
    await prisma.labTest.update({ where: { id }, data });
    return NextResponse.json({ success: true });
  });
}

/** Takes a test off the list. Past orders for it are kept. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Lab test DELETE', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await labOf(user.id);
    const { id } = await params;
    const test = await prisma.labTest.findUnique({ where: { id }, select: { labId: true } });
    if (!test || test.labId !== lab.id) throw new ApiError('Test not found.', 404);
    await prisma.labTest.delete({ where: { id } });
    return NextResponse.json({ success: true });
  });
}
