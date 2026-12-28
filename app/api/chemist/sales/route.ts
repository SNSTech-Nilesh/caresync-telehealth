import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { clinicDate, clinicDayBounds, isDate } from '@/lib/clinic-time';
import { patientNameOf, RX_SELECT, thisMonth, wholeNumber } from '@/lib/chemist/server';
import { allocate, type Batch } from '@/lib/chemist/medicine';

export async function GET(req: NextRequest) {
  return handle('Chemist sales', async () => {
    await requireUser(req, 'CHEMIST');
    const date = req.nextUrl.searchParams.get('date') || clinicDate();
    if (!isDate(date)) throw new ApiError('Choose a valid date.');
    const { dayStart, dayEnd } = clinicDayBounds(date);
    const bills = await prisma.sale.findMany({
      where: { createdAt: { gte: dayStart, lte: dayEnd } },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({ bills });
  });
}

/** Gives medicines for a prescription: takes them from stock and makes the bill, or does neither. */
export async function POST(req: NextRequest) {
  return handle('Chemist sale', async () => {
    const user = await requireUser(req, 'CHEMIST');
    const body = await readJson(req);
    if (!['CASH', 'UPI', 'CARD'].includes(body.paymentMethod)) throw new ApiError('Choose how it was paid.');
    const rows: unknown[] = Array.isArray(body.lines) ? body.lines.slice(0, 40) : [];
    if (!rows.length) throw new ApiError('Tick at least one medicine.');
    const lines = rows.map((r) => {
      const l = (r ?? {}) as Record<string, unknown>;
      // itemId is empty for a medicine that is not on the prescription.
      return { itemId: l.itemId ? String(l.itemId) : null, medicineId: String(l.medicineId), quantity: wholeNumber(l.quantity, 'the quantity', 1, 5000) };
    });
    const prescribedIds = lines.flatMap((l) => (l.itemId ? [l.itemId] : []));
    if (new Set(prescribedIds).size !== prescribedIds.length) throw new ApiError('A medicine is listed twice.');
    const id = String(body.prescriptionId);
    const month = thisMonth();

    const sale = await prisma.$transaction(
      async (tx) => {
        // One counter at a time per prescription, and per medicine.
        await tx.$queryRaw`SELECT id FROM "Prescription" WHERE id = ${id} FOR UPDATE`;
        const rx = await tx.prescription.findFirst({ where: { id, status: 'ISSUED' }, select: RX_SELECT });
        if (!rx) throw new ApiError('Prescription not found.', 404);
        if (rx.revision !== body.revision) throw new ApiError('The doctor changed this prescription. Check the new one before giving medicines.', 409);
        if (rx.sales.length !== body.seen) throw new ApiError('Medicines were just given for this prescription. Check what is left.', 409);

        const medicineIds = [...new Set(lines.map((l) => l.medicineId))].sort();
        await tx.$queryRaw`SELECT id FROM "Medicine" WHERE id = ANY(${medicineIds}) ORDER BY id FOR UPDATE`;
        const medicines = await tx.medicine.findMany({ where: { id: { in: medicineIds } }, include: { batches: true } });

        const items = lines.flatMap((l) => {
          const item = l.itemId ? rx.items.find((i) => i.id === l.itemId) : undefined;
          const medicine = medicines.find((m) => m.id === l.medicineId);
          if (!medicine || (l.itemId && !item)) throw new ApiError('A medicine on this list no longer exists. Open the prescription again.', 409);
          const parts = allocate(medicine.batches as Batch[], l.quantity, month);
          if (!parts) throw new ApiError(`There is not enough ${medicine.name} in stock.`, 409);
          return parts.map((p) => {
            p.batch.quantity -= p.quantity; // two lines may use the same medicine
            return {
              prescribedName: item?.name ?? medicine.name,
              name: medicine.name,
              batchId: p.batch.id,
              batchNo: p.batch.batchNo,
              expiry: p.batch.expiry,
              quantity: p.quantity,
              amount: p.amount,
            };
          });
        });
        for (const i of items) {
          const { count } = await tx.medicineBatch.updateMany({
            where: { id: i.batchId, quantity: { gte: i.quantity } },
            data: { quantity: { decrement: i.quantity } },
          });
          if (!count) throw new ApiError(`There is not enough ${i.name} in stock.`, 409);
        }
        return tx.sale.create({
          data: {
            prescriptionId: rx.id,
            prescriptionNumber: rx.number,
            patientId: rx.patientId,
            patientName: patientNameOf(rx),
            doctorName: rx.doctor.fullName,
            soldBy: user.name,
            paymentMethod: body.paymentMethod,
            total: items.reduce((sum, i) => sum + i.amount, 0),
            items: { createMany: { data: items } },
          },
          include: { items: true },
        });
      },
      { maxWait: 10_000, timeout: 20_000 }
    );
    return NextResponse.json({ bill: sale });
  });
}
