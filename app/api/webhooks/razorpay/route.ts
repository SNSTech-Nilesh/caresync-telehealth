import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { handle } from '@/lib/auth/session';
import { hmac, sameSecret } from '@/lib/payments/razorpay';
import { syncPayment } from '@/lib/services/payment-service';

/**
 * Razorpay calls this when money moves. The message is only a prompt: what happened is read back from Razorpay,
 * so repeated, late or out-of-order messages do no harm. A failure answers 500 and Razorpay sends it again.
 */
export async function POST(req: NextRequest) {
  return handle('Razorpay webhook', async () => {
    const raw = await req.text();
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!secret || !sameSecret(req.headers.get('x-razorpay-signature'), hmac(raw, secret))) {
      return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
    }
    const { payload = {} } = JSON.parse(raw);
    const { payment, order, payment_link: link, refund } = payload;
    const gatewayIds = [payment?.entity?.order_id, order?.entity?.id, link?.entity?.id].filter(Boolean);
    const paymentIds = [payment?.entity?.id, refund?.entity?.payment_id].filter(Boolean);
    const rows = await prisma.payment.findMany({
      where: { OR: [{ gatewayId: { in: gatewayIds } }, { paymentId: { in: paymentIds } }] },
      select: { id: true },
    });
    for (const { id } of rows) await syncPayment(id);
    return NextResponse.json({ received: true });
  });
}
