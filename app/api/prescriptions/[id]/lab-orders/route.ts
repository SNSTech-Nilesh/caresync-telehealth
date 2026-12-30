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
      select: { testName: true, lab: { select: { id: true, name: true } } },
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
    ].map((testName) => ({
      testName,
      order: rx.labOrders.find((o) => o.testName === testName) ? view(rx.labOrders.find((o) => o.testName === testName)!) : null,
      options: offers.filter((o) => o.testName === testName).map((o) => ({ id: o.lab.id, name: o.lab.name })),
    }));
    return NextResponse.json({ tests: rows });
  });
}

/** Sends each test to a lab. A test that has already been reported stays where it went. */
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
      select: { labId: true, testName: true },
    });
    for (const r of routes) {
      if (!offers.some((o) => o.labId === r.labId && o.testName === r.testName)) {
        throw new ApiError(`That laboratory does not do ${r.testName}. Choose another.`);
      }
    }
    const reported = rx.labOrders.find((o) => o.status === 'REPORTED' && routes.some((r) => r.testName === o.testName));
    if (reported) throw new ApiError(`${reported.testName} has already been reported.`);

    await prisma.$transaction(
      routes.map((r) =>
        prisma.labOrder.upsert({
          where: { prescriptionId_testName: { prescriptionId: id, testName: r.testName } },
          create: { prescriptionId: id, testName: r.testName, labId: r.labId },
          update: { labId: r.labId, sentAt: new Date() },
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
      labOrders: {
        select: { id: true, testName: true, status: true, labId: true, sentAt: true, reportedAt: true, reportName: true, lab: { select: { name: true } } },
      },
    },
  });
  if (!rx) throw new ApiError('Prescription not found.', 404);
  if (rx.status !== 'ISSUED') throw new ApiError('Tests can be sent once the doctor has issued the prescription.');
  return rx;
}
