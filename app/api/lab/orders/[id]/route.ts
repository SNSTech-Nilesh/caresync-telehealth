import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { labOf } from '@/lib/lab/server';
import { NEXT_STAGE, type Stage } from '@/lib/lab/types';
import { clean } from '@/lib/chemist/server';

/** The lab moves one of its tests on (sample taken, in the lab) and saves its own note. Reports go through the upload. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Lab order PATCH', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await labOf(user.id);
    const { id } = await params;
    const body = await readJson(req);
    const order = await prisma.labOrder.findUnique({ where: { id }, select: { labId: true, status: true } });
    if (!order || order.labId !== lab.id) throw new ApiError('Test not found.', 404);

    const data: { labNote?: string | null; status?: Stage; sampleCollectedAt?: Date; processingAt?: Date } = {};
    if ('labNote' in body) data.labNote = clean(body.labNote, 500) || null;
    if (body.to !== undefined) {
      const current = order.status as Stage;
      if (NEXT_STAGE[current] !== body.to) throw new ApiError('That test cannot move to that stage yet.');
      data.status = body.to;
      if (body.to === 'COLLECTED') data.sampleCollectedAt = new Date();
      if (body.to === 'PROCESSING') data.processingAt = new Date();
    }
    if (!Object.keys(data).length) throw new ApiError('Nothing to save.');
    await prisma.labOrder.update({ where: { id }, data });
    return NextResponse.json({ success: true });
  });
}
