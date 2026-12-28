import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireUser } from '@/lib/auth/session';
import { givenOf, isClosed, patientNameOf, RX_SELECT, stateOf } from '@/lib/chemist/server';
import { medicineKey } from '@/lib/chemist/medicine';

/** One prescription with the matching stock and this patient's earlier bills. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Chemist prescription', async () => {
    await requireUser(req, 'CHEMIST');
    const { id } = await params;
    const [rx, names] = await Promise.all([
      prisma.prescription.findFirst({ where: { id, status: 'ISSUED' }, select: RX_SELECT }),
      prisma.medicine.findMany({ select: { id: true, name: true } }),
    ]);
    if (!rx) throw new ApiError('Prescription not found.', 404);

    const byKey = new Map(names.map((m) => [medicineKey(m.name), m.id]));
    const matchId = (name: string) => byKey.get(medicineKey(name));
    const patientName = patientNameOf(rx);
    const [stock, bills] = await Promise.all([
      prisma.medicine.findMany({
        where: { id: { in: rx.items.map((i) => matchId(i.name)).filter((x): x is string => Boolean(x)) } },
        include: { batches: true },
      }),
      // Family members share a mobile number, so the name has to match too.
      prisma.sale.findMany({ where: { patientId: rx.patientId, patientName }, include: { items: true }, orderBy: { createdAt: 'desc' }, take: 30 }),
    ]);
    const given = givenOf(rx);
    return NextResponse.json({
      prescription: {
        id: rx.id,
        number: rx.number,
        revision: rx.revision,
        issuedAt: rx.issuedAt,
        state: stateOf(rx),
        closed: isClosed(rx),
        seen: rx.sales.length,
        patientName,
        phoneNumber: rx.patient.phoneNumber,
        dateOfBirth: rx.appointment.dateOfBirth,
        gender: rx.appointment.gender,
        doctorName: rx.doctor.fullName,
        items: rx.items.map(({ prescriptionId: _rx, position: _pos, ...i }) => ({
          ...i,
          given: given.get(i.name) ?? 0,
          match: stock.find((m) => m.id === matchId(i.name)) ?? null,
        })),
        bills,
      },
    });
  });
}
