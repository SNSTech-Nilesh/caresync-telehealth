import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireDoctor } from '@/lib/auth/session';
import { getDoctorPage } from '@/lib/services/doctor-page';

type Ctx = { params: Promise<{ id: string }> };

/** Changes the words under a picture. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  return handle('Doctor image PATCH', async () => {
    const { doctor } = await requireDoctor(req);
    const { caption } = await readJson(req);
    const { count } = await prisma.doctorImage.updateMany({
      where: { id: (await params).id, doctorId: doctor.id },
      data: { caption: typeof caption === 'string' ? caption.trim().slice(0, 120) || null : null },
    });
    if (!count) throw new ApiError('That picture was not found.', 404);
    return NextResponse.json({ page: await getDoctorPage(doctor.id) });
  });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  return handle('Doctor image DELETE', async () => {
    const { doctor } = await requireDoctor(req);
    await prisma.doctorImage.deleteMany({ where: { id: (await params).id, doctorId: doctor.id } });
    return NextResponse.json({ page: await getDoctorPage(doctor.id) });
  });
}
