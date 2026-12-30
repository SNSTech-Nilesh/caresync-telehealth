import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { toTestList } from '@/lib/prescription/tests';
import { cleanTest } from '@/lib/lab/server';

/** The tests on an issued prescription, with the lab each one went to and the labs that can do it. Reception only. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Prescription lab orders GET', async () => {
    await requireUser(req, 'RECEPTIONIST');
    const { id } = await params;
    const rx = await loadIssued(id);
    const tests = toTestList(rx.investigations ?? '');
    const offers = await prisma.labTest.findMany({
      where: { testName: { in: tests } },
      select: { testName: true, price: true, turnaroundHours: true, lab: { select: { id: true, name: true } } },
      orderBy: { lab: { name: 'asc' } },
    });
    const view = (order: (typeof rx.labOrders)[number]) => ({
      id: order.id,
      status: order.status,
      labId: order.labId,
      labName: order.lab.name,
      sentAt: order.sentAt,
      reportedAt: order.reportedAt,
      reportName: order.reportName,
    });
    const rows = [
      ...tests,
      // A test the doctor has since taken off the list may still have been sent; keep it visible.
      ...rx.labOrders.map((o) => o.testName).filter((n) => !tests.includes(n)),
    ].map((testName) => {
      const order = rx.labOrders.find((o) => o.testName === testName);
      return {
        testName,
        order: order ? view(order) : null,
        options: offers
          .filter((o) => o.testName === testName)
          .map((o) => ({ id: o.lab.id, name: o.lab.name, price: o.price, turnaroundHours: o.turnaroundHours })),
      };
    });
    return NextResponse.json({ tests: rows });
  });
}

/**
 * Sends each test to a lab. The doctor's diagnosis and clinic phone go with it, and the lab's price and promised
 * time are copied in, so later price or list changes do not alter an order already sent.
 * A test that has already been reported stays where it went.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Prescription lab orders POST', async () => {
    await requireUser(req, 'RECEPTIONIST');
    const { id } = await params;
    const body = await readJson(req);
    const rx = await loadIssued(id);
    const onList = new Set(toTestList(rx.investigations ?? ''));

    const routes: { testName: string; labId: string }[] = [];
    for (const r of Array.isArray(body.routes) ? body.routes : []) {
      const testName = cleanTest(r?.testName);
      const labId = typeof r?.labId === 'string' ? r.labId : '';
      if (!testName || !labId) continue;
      if (!onList.has(testName)) throw new ApiError(`${testName} is not on this prescription.`);
      routes.push({ testName, labId });
    }
    if (!routes.length) throw new ApiError('Choose a laboratory for the test.');

    const offers = await prisma.labTest.findMany({
      where: { OR: routes.map((r) => ({ labId: r.labId, testName: r.testName })) },
      select: { labId: true, testName: true, price: true, turnaroundHours: true },
    });
    const reported = rx.labOrders.find((o) => o.status === 'REPORTED' && routes.some((r) => r.testName === o.testName));
    if (reported) throw new ApiError(`${reported.testName} has already been reported.`);

    const indication = rx.diagnosis || rx.complaints || null;
    const doctorPhone = rx.doctor.clinicPhone || null;
    const now = Date.now();
    const terms = routes.map((r) => {
      const offer = offers.find((o) => o.labId === r.labId && o.testName === r.testName);
      if (!offer) throw new ApiError(`That laboratory does not do ${r.testName}. Choose another.`);
      return {
        testName: r.testName,
        labId: r.labId,
        price: offer.price,
        dueAt: offer.turnaroundHours ? new Date(now + offer.turnaroundHours * 3_600_000) : null,
      };
    });

    await prisma.$transaction(
      terms.map((t) =>
        prisma.labOrder.upsert({
          where: { prescriptionId_testName: { prescriptionId: id, testName: t.testName } },
          create: { prescriptionId: id, testName: t.testName, labId: t.labId, price: t.price, dueAt: t.dueAt, indication, doctorPhone },
          update: { labId: t.labId, sentAt: new Date(), status: 'SENT', sampleCollectedAt: null, processingAt: null, price: t.price, dueAt: t.dueAt, indication, doctorPhone },
        })
      )
    );
    return NextResponse.json({ success: true });
  });
}

/** Tests go out only once the doctor has issued the prescription. */
async function loadIssued(id: string) {
  const rx = await prisma.prescription.findUnique({
    where: { id },
    select: {
      status: true,
      investigations: true,
      diagnosis: true,
      complaints: true,
      doctor: { select: { clinicPhone: true } },
      labOrders: {
        select: { id: true, testName: true, status: true, labId: true, sentAt: true, reportedAt: true, reportName: true, lab: { select: { name: true } } },
      },
    },
  });
  if (!rx) throw new ApiError('Prescription not found.', 404);
  if (rx.status !== 'ISSUED') throw new ApiError('Tests can be sent once the doctor has issued the prescription.');
  return rx;
}
