import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireUser } from '@/lib/auth/session';

/** Cancels a bill and puts its medicines back in stock. The bill stays on record, marked cancelled. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Chemist cancel', async () => {
    await requireUser(req, 'CHEMIST');
    const { id } = await params;
    await prisma.$transaction(
      async (tx) => {
        const { count } = await tx.sale.updateMany({ where: { id, cancelledAt: null }, data: { cancelledAt: new Date() } });
        if (!count) throw new ApiError('This bill was not found or is already cancelled.', 404);
        const items = await tx.saleItem.findMany({ where: { saleId: id, batchId: { not: null } }, orderBy: { batchId: 'asc' } });
        for (const i of items) await tx.medicineBatch.update({ where: { id: i.batchId! }, data: { quantity: { increment: i.quantity } } });
      },
      { maxWait: 10_000, timeout: 20_000 }
    );
    return NextResponse.json({ success: true });
  });
}
