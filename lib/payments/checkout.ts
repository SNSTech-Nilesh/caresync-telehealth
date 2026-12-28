import type { PendingBooking } from '@/lib/types/booking';

export interface CheckoutResult {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (event: 'payment.failed', fn: (r: { error?: { description?: string } }) => void) => void };
  }
}

let script: Promise<void> | null = null;

function load(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  script ??= new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = 'https://checkout.razorpay.com/v1/checkout.js';
    el.onload = () => resolve();
    el.onerror = () => {
      script = null;
      el.remove();
      reject(new Error('The payment window did not open. Check your internet and try again.'));
    };
    document.head.appendChild(el);
  });
  return script;
}

/** Opens Razorpay's payment window. Resolves with its answer, or null when the person closes it. Throws if they close it after a failed try. */
export async function payWithRazorpay(p: PendingBooking, who: { name: string; phone: string }, clinic: string, about: string) {
  await load();
  return new Promise<CheckoutResult | null>((resolve, reject) => {
    let failed: string | null = null;
    const checkout = new window.Razorpay!({
      key: p.keyId,
      order_id: p.orderId,
      amount: p.amount,
      currency: 'INR',
      name: clinic,
      description: about,
      prefill: { name: who.name, contact: who.phone },
      theme: { color: '#0f4a38' },
      timeout: Math.max(30, Math.floor((+new Date(p.heldUntil) - Date.now()) / 1000)),
      handler: (r: CheckoutResult) => resolve(r),
      modal: { ondismiss: () => (failed ? reject(new Error(`The payment did not go through. ${failed}`)) : resolve(null)), confirm_close: true },
    });
    // Razorpay's window lets them try again, so this is only shown if they give up.
    checkout.on('payment.failed', (r) => {
      failed = r.error?.description || 'You can try again.';
    });
    checkout.open();
  });
}
