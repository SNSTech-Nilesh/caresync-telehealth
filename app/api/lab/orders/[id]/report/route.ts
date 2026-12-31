import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireUser } from '@/lib/auth/session';
import { MAX_REPORT_BYTES, labOf, reportName, reportType } from '@/lib/lab/server';

/** The lab uploads the report for one of its tests. Uploading again replaces the earlier file. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Lab report POST', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await labOf(user.id);
    const { id } = await params;
    const order = await prisma.labOrder.findUnique({ where: { id }, select: { id: true, labId: true, testName: true } });
    if (!order || order.labId !== lab.id) throw new ApiError('Test not found.', 404);

    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) throw new ApiError('Choose the report file.');
    if (file.size > MAX_REPORT_BYTES) throw new ApiError('That file is too large. Choose one under 8 MB.', 413);
    const data = new Uint8Array(await file.arrayBuffer());
    const type = reportType(data);
    if (!type) throw new ApiError('Use a PDF, JPG or PNG file.');

    await prisma.labOrder.update({
      where: { id },
      data: { status: 'REPORTED', report: data, reportType: type, reportName: reportName(file.name, type, order.testName), reportedAt: new Date() },
    });
    return NextResponse.json({ success: true });
  });
}

/** The report file, for the lab that sent it or for reception to hand over. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Lab report GET', async () => {
    const user = await requireUser(req, 'LAB', 'RECEPTIONIST', 'PATIENT');
    const { id } = await params;
    const order = await prisma.labOrder.findUnique({
      where: { id },
      select: { labId: true, report: true, reportType: true, reportName: true, prescription: { select: { patientId: true } } },
    });
    if (!order) throw new ApiError('Report not found.', 404);
    // A lab sees its own reports, reception sees any, and a patient sees only the reports of their own tests.
    if (user.role === 'LAB' && (await labOf(user.id)).id !== order.labId) throw new ApiError('Report not found.', 404);
    if (user.role === 'PATIENT' && order.prescription.patientId !== user.id) throw new ApiError('Report not found.', 404);
    if (!order.report) throw new ApiError('The report has not been uploaded yet.', 404);

    return new Response(new Uint8Array(order.report), {
      headers: {
        'Content-Type': order.reportType ?? 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${order.reportName ?? 'report'}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  });
}
