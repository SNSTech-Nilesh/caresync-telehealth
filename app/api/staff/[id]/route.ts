import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireDoctor } from '@/lib/auth/session';

/** Ends someone's staff access at once: every request reads the role again. The account itself is kept. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Staff DELETE', async () => {
    await requireDoctor(req);
    const { id } = await params;
    const { count } = await prisma.user.updateMany({ where: { id, role: { in: ['RECEPTIONIST', 'CHEMIST'] } }, data: { role: 'PATIENT' } });
    if (!count) throw new ApiError('Staff member not found.', 404);
    return NextResponse.json({ success: true });
  });
}
