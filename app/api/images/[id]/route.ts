import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle } from '@/lib/auth/session';

/** A picture from the doctor's public profile. A picture never changes under its id, so browsers may keep it. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Image GET', async () => {
    const image = await prisma.doctorImage.findUnique({ where: { id: (await params).id }, select: { type: true, data: true } });
    if (!image) throw new ApiError('Picture not found.', 404);
    return new Response(new Uint8Array(image.data), {
      headers: {
        'Content-Type': image.type,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
      },
    });
  });
}
