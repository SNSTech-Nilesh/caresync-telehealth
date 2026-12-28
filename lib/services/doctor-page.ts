import { cache } from 'react';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { ApiError } from '@/lib/auth/session';
import { EMPTY_PAGE, ENTRY_KINDS, type DoctorPageView, type EntryKind } from '@/lib/types/doctor-page';

/** Everything on the doctor's public profile except the pictures themselves. */
export async function getDoctorPage(doctorId: string): Promise<DoctorPageView> {
  const [page, entries, images] = await Promise.all([
    prisma.doctorPage.findUnique({ where: { doctorId } }),
    prisma.doctorEntry.findMany({ where: { doctorId }, orderBy: { createdAt: 'desc' } }),
    prisma.doctorImage.findMany({
      where: { doctorId, kind: { in: ['PROFILE', 'CLINIC'] } },
      select: { id: true, kind: true, caption: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  return {
    practisingSince: page?.practisingSince ?? null,
    languages: page?.languages ?? null,
    treats: page?.treats ?? null,
    photoId: images.findLast((i) => i.kind === 'PROFILE')?.id ?? null,
    clinicPhotos: images.filter((i) => i.kind === 'CLINIC').map(({ id, caption }) => ({ id, caption })),
    // Newest first by the last year mentioned; lines without a year keep the order they were added in.
    entries: entries
      .map(({ doctorId: _d, ...e }) => ({ ...e, kind: e.kind as EntryKind, createdAt: e.createdAt.toISOString() }))
      .sort((a, b) => lastYear(b.period) - lastYear(a.period)),
  };
}

const lastYear = (period: string | null) => (/present|now|today/i.test(period ?? '') ? 9999 : Number(period?.match(/\d{4}/g)?.at(-1) ?? 0));

/** For the patient site: a missing table or a passing fault leaves the extra sections out instead of breaking the page. */
export const getPublicPage = cache(async (doctorId: string): Promise<DoctorPageView> => {
  try {
    return await getDoctorPage(doctorId);
  } catch (err) {
    console.error('[Doctor page]', err);
    return EMPTY_PAGE;
  }
});

/** Checks what the doctor typed for one entry. */
export async function readEntry(body: Record<string, unknown>, doctorId: string, currentId?: string) {
  const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const kind = ENTRY_KINDS.find((k) => k === body.kind);
  if (!kind) throw new ApiError('Choose what you are adding.');
  const title = text(body.title, 200);
  if (!title) throw new ApiError('Add a title.');
  const article = text(body.body, 20_000);
  let link = text(body.link, 500);
  if (link) {
    if (!/^[a-z][a-z0-9+.-]*:/i.test(link)) link = `https://${link}`;
    const url = URL.canParse(link) ? new URL(link) : null;
    if (!url || !['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) throw new ApiError('Enter a full web address for the link.');
    link = url.href;
  }
  if (kind === 'ARTICLE' && !article && !link) throw new ApiError('Write the article, or add a link to it.');
  const imageId = text(body.imageId, 60);
  if (imageId) {
    const image = await prisma.doctorImage.findFirst({
      where: { id: imageId, doctorId, kind: 'ENTRY', OR: [{ entry: null }, ...(currentId ? [{ entry: { id: currentId } }] : [])] },
      select: { id: true },
    });
    if (!image) throw new ApiError('That picture is no longer available. Add it again.');
  }
  return { kind, title, place: text(body.place, 200), period: text(body.period, 60), body: article, link, imageId } satisfies Prisma.DoctorEntryUncheckedUpdateInput;
}

/** The file's own first bytes decide what it is; the name and the browser's label are not trusted. */
export function imageType(data: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...data.slice(from, to));
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}
