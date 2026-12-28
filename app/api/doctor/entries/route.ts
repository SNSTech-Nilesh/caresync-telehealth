import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireDoctor } from '@/lib/auth/session';
import { getDoctorPage, readEntry } from '@/lib/services/doctor-page';

export async function POST(req: NextRequest) {
  return handle('Doctor entry POST', async () => {
    const { doctor } = await requireDoctor(req);
    if ((await prisma.doctorEntry.count({ where: { doctorId: doctor.id } })) >= 300) throw new ApiError('You have reached the limit of 300 entries.');
    await prisma.doctorEntry.create({ data: { doctorId: doctor.id, ...(await readEntry(await readJson(req), doctor.id)) } });
    return NextResponse.json({ page: await getDoctorPage(doctor.id) });
  });
}
