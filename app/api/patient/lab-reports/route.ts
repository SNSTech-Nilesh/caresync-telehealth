import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { handle, requireUser } from '@/lib/auth/session';
import { rxNumber } from '@/lib/prescription/frequency';

/** Lab reports for the signed-in patient's own tests. Other people's reports are never returned. */
export async function GET(req: NextRequest) {
  return handle('Patient lab reports GET', async () => {
    const user = await requireUser(req, 'PATIENT');
    const orders = await prisma.labOrder.findMany({
      where: { status: 'REPORTED', prescription: { patientId: user.id } },
      orderBy: { reportedAt: 'desc' },
      take: 100,
      select: {
        id: true,
        testName: true,
        reportedAt: true,
        reportName: true,
        lab: { select: { name: true } },
        prescription: { select: { number: true, issuedAt: true, doctor: { select: { fullName: true } } } },
      },
    });
    return NextResponse.json({
      reports: orders.map((o) => ({
        id: o.id,
        testName: o.testName,
        labName: o.lab.name,
        reportedAt: o.reportedAt,
        reportName: o.reportName,
        prescriptionNo: rxNumber(o.prescription.number),
        doctorName: o.prescription.doctor.fullName,
        visitDate: o.prescription.issuedAt,
      })),
    });
  });
}
