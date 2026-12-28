import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireDoctor } from '@/lib/auth/session';
import { getDoctorPage, readEntry } from '@/lib/services/doctor-page';

type Ctx = { params: Promise<{ id: string }> };

async function own(req: NextRequest, { params }: Ctx) {
  const { doctor } = await requireDoctor(req);
  const entry = await prisma.doctorEntry.findFirst({ where: { id: (await params).id, doctorId: doctor.id } });
  if (!entry) throw new ApiError('That entry was not found.', 404);
  return { doctor, entry };
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  return handle('Doctor entry PATCH', async () => {
    const { doctor, entry } = await own(req, ctx);
    const data = await readEntry(await readJson(req), doctor.id, entry.id);
    await prisma.doctorEntry.update({ where: { id: entry.id }, data });
    if (entry.imageId && entry.imageId !== data.imageId) await prisma.doctorImage.deleteMany({ where: { id: entry.imageId } });
    return NextResponse.json({ page: await getDoctorPage(doctor.id) });
  });
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  return handle('Doctor entry DELETE', async () => {
    const { doctor, entry } = await own(req, ctx);
    await prisma.$transaction([
      prisma.doctorEntry.delete({ where: { id: entry.id } }),
      prisma.doctorImage.deleteMany({ where: { id: entry.imageId ?? '' } }),
    ]);
    return NextResponse.json({ page: await getDoctorPage(doctor.id) });
  });
}
