import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { clean, thisMonth, wholeNumber } from '@/lib/chemist/server';
import { FORMS, medicineKey } from '@/lib/chemist/medicine';

export async function GET(req: NextRequest) {
  return handle('Stock GET', async () => {
    await requireUser(req, 'CHEMIST');
    const stock = await prisma.medicine.findMany({ include: { batches: { orderBy: { expiry: 'asc' } } }, orderBy: { name: 'asc' } });
    return NextResponse.json({ stock });
  });
}

/** Adds a delivered batch, creating the medicine the first time it is stocked. */
export async function POST(req: NextRequest) {
  return handle('Stock POST', async () => {
    await requireUser(req, 'CHEMIST');
    const body = await readJson(req);
    const name = clean(body.name, 160);
    const batchNo = clean(body.batchNo, 40).toUpperCase();
    const expiry = String(body.expiry ?? '');
    if (!name) throw new ApiError('Enter the medicine name.');
    if (!Object.hasOwn(FORMS, String(body.form))) throw new ApiError('Choose the type of medicine.');
    if (!batchNo) throw new ApiError('Enter the batch number from the pack.');
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(expiry)) throw new ApiError('Choose the expiry month and year.');
    if (expiry < thisMonth()) throw new ApiError('This batch has already expired.');
    const packs = wholeNumber(body.packs, 'the number of packs', 1, 10_000);
    const unitsPerPack = wholeNumber(body.unitsPerPack, 'the number in each pack', 1, 1000);
    const lowAt = wholeNumber(body.lowAt, 'the low stock level', 0);
    const packPrice = Math.round(Number(body.packPrice) * 100);
    if (!(packPrice > 0 && packPrice <= 100_000_000)) throw new ApiError('Enter the MRP of one pack.');

    const key = medicineKey(name);
    const quantity = packs * unitsPerPack;
    const saved = await prisma.$transaction(async (tx) => {
      // One delivery of a medicine is saved at a time, so a new medicine is never created twice.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`stock:${key}`}))`;
      const known = (await tx.medicine.findMany({ select: { id: true, name: true } })).find((m) => medicineKey(m.name) === key);
      const medicine = known
        ? await tx.medicine.update({ where: { id: known.id }, data: { lowAt } })
        : await tx.medicine.create({ data: { name, form: body.form, lowAt } });
      const same = await tx.medicineBatch.findUnique({ where: { medicineId_batchNo: { medicineId: medicine.id, batchNo } } });
      if (same && (same.expiry !== expiry || same.packPrice !== packPrice || same.unitsPerPack !== unitsPerPack)) {
        throw new ApiError(`Batch ${batchNo} is already in stock with a different expiry, pack size or MRP. Check the pack.`);
      }
      if (same) await tx.medicineBatch.update({ where: { id: same.id }, data: { quantity: { increment: quantity } } });
      else await tx.medicineBatch.create({ data: { medicineId: medicine.id, batchNo, expiry, unitsPerPack, packPrice, quantity } });
      return medicine;
    });
    return NextResponse.json({ name: saved.name, form: saved.form, quantity });
  });
}
