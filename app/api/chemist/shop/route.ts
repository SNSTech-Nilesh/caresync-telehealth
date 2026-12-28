import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { clean } from '@/lib/chemist/server';

export async function GET(req: NextRequest) {
  return handle('Shop GET', async () => {
    await requireUser(req, 'CHEMIST');
    return NextResponse.json({ shop: await prisma.chemistShop.findUnique({ where: { id: 1 } }) });
  });
}

export async function PUT(req: NextRequest) {
  return handle('Shop PUT', async () => {
    await requireUser(req, 'CHEMIST');
    const body = await readJson(req);
    const data = {
      name: clean(body.name, 100),
      address: clean(body.address, 200) || null,
      phone: clean(body.phone, 30) || null,
      licenceNumber: clean(body.licenceNumber, 80) || null,
      gstin: clean(body.gstin, 15).toUpperCase() || null,
    };
    if (!data.name) throw new ApiError('Enter the shop name.');
    if (data.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(data.gstin)) throw new ApiError('This GSTIN is not valid. It has 15 letters and numbers.');
    const shop = await prisma.chemistShop.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    return NextResponse.json({ shop });
  });
}
