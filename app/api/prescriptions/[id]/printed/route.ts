import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';

/** Reception marks a copy as printed so the desk can see what is still waiting. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Prescription printed', async () => {
    await requireUser(req, 'RECEPTIONIST');
    const { id } = await params;
    const { copy } = await readJson(req);
    const { count } = await prisma.prescription.updateMany({
      where: { id, status: 'ISSUED' },
      data: copy === 'medicines' ? { medicinesPrintedAt: new Date() } : { printedAt: new Date() },
    });
    if (!count) throw new ApiError('Prescription not found.', 404);
    return NextResponse.json({ success: true });
  });
}
