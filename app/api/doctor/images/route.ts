import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireDoctor } from '@/lib/auth/session';
import { getDoctorPage, imageType } from '@/lib/services/doctor-page';
import { MAX_CLINIC_PHOTOS } from '@/lib/types/doctor-page';

const MAX_BYTES = 3_000_000;

/** Adds a picture. A new profile photo takes the place of the old one. */
export async function POST(req: NextRequest) {
  return handle('Doctor image POST', async () => {
    const { doctor } = await requireDoctor(req);
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    const kind = String(form?.get('kind') ?? '');
    if (!['PROFILE', 'CLINIC', 'ENTRY'].includes(kind) || !(file instanceof File)) throw new ApiError('Choose a picture.');
    if (file.size > MAX_BYTES) throw new ApiError('That picture is too large. Choose one under 3 MB.', 413);
    const data = new Uint8Array(await file.arrayBuffer());
    const type = imageType(data);
    if (!type) throw new ApiError('Use a JPG, PNG or WebP picture.');

    const doctorId = doctor.id;
    if (kind === 'CLINIC' && (await prisma.doctorImage.count({ where: { doctorId, kind } })) >= MAX_CLINIC_PHOTOS) {
      throw new ApiError(`You can show up to ${MAX_CLINIC_PHOTOS} clinic photos. Remove one first.`);
    }
    // Pictures picked for an entry that was never saved are cleared out after an hour.
    if (kind === 'ENTRY') {
      await prisma.doctorImage.deleteMany({ where: { doctorId, kind, entry: null, createdAt: { lt: new Date(Date.now() - 3_600_000) } } });
    }
    const caption = String(form?.get('caption') ?? '').trim().slice(0, 120) || null;
    const image = await prisma.doctorImage.create({ data: { doctorId, kind, type, data, caption }, select: { id: true } });
    if (kind === 'PROFILE') await prisma.doctorImage.deleteMany({ where: { doctorId, kind, id: { not: image.id } } });
    return NextResponse.json({ id: image.id, page: await getDoctorPage(doctorId) });
  });
}
