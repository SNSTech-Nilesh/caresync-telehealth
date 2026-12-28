import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, requireUser } from '@/lib/auth/session';
import { renderBillPdf } from '@/lib/chemist/bill-pdf';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Chemist bill', async () => {
    await requireUser(req, 'CHEMIST');
    const { id } = await params;
    const [bill, shop] = await Promise.all([
      prisma.sale.findUnique({ where: { id }, include: { items: true } }),
      prisma.chemistShop.findUnique({ where: { id: 1 } }),
    ]);
    if (!bill) throw new ApiError('Bill not found.', 404);
    const pdf = await renderBillPdf(bill, shop);
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="Bill-${bill.number}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  });
}
