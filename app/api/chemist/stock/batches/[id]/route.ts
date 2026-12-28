import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { wholeNumber } from '@/lib/chemist/server';

/** Corrects a batch after a shelf count. `was` guards against a sale made while counting. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Stock count', async () => {
    await requireUser(req, 'CHEMIST');
    const { id } = await params;
    const body = await readJson(req);
    const quantity = wholeNumber(body.quantity, 'the quantity', 0);
    const { count } = await prisma.medicineBatch.updateMany({ where: { id, quantity: wholeNumber(body.was, 'the old quantity', 0) }, data: { quantity } });
    if (!count) throw new ApiError('This stock changed while you were counting. Check it again.', 409);
    return NextResponse.json({ success: true });
  });
}
