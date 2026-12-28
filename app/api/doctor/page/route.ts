import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireDoctor } from '@/lib/auth/session';
import { getPrimaryDoctor } from '@/lib/services/booking-service';
import { getDoctorPage } from '@/lib/services/doctor-page';

/** The signed-in doctor's own public profile, for editing. */
export async function GET(req: NextRequest) {
  return handle('Doctor page GET', async () => {
    const { doctor } = await requireDoctor(req);
    const [page, primary] = await Promise.all([getDoctorPage(doctor.id), getPrimaryDoctor()]);
    return NextResponse.json({ page, onWebsite: primary?.id === doctor.id });
  });
}

export async function PATCH(req: NextRequest) {
  return handle('Doctor page PATCH', async () => {
    const { doctor } = await requireDoctor(req);
    const body = await readJson(req);
    const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    const year = body.practisingSince ? Number(body.practisingSince) : null;
    if (year !== null && (!Number.isInteger(year) || year < 1940 || year > new Date().getFullYear())) {
      throw new ApiError('Enter the year you started practising, for example 2008.');
    }
    const data = { practisingSince: year, languages: text(body.languages, 200), treats: text(body.treats, 2000) };
    await prisma.doctorPage.upsert({ where: { doctorId: doctor.id }, create: { doctorId: doctor.id, ...data }, update: data });
    return NextResponse.json({ page: await getDoctorPage(doctor.id) });
  });
}
