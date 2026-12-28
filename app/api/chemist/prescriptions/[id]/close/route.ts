import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';

/** `closed: true` when the patient does not want the rest; `false` puts it back in the waiting list. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Chemist close', async () => {
    await requireUser(req, 'CHEMIST');
    const { id } = await params;
    const { closed } = await readJson(req);
    const rx = await prisma.prescription.findFirst({ where: { id, status: 'ISSUED' }, select: { revision: true } });
    if (!rx) throw new ApiError('Prescription not found.', 404);
    if (closed) {
      await prisma.prescriptionClosure.upsert({
        where: { prescriptionId: id },
        create: { prescriptionId: id, revision: rx.revision },
        update: { revision: rx.revision, closedAt: new Date() },
      });
    } else {
      await prisma.prescriptionClosure.deleteMany({ where: { prescriptionId: id } });
    }
    return NextResponse.json({ success: true });
  });
}
