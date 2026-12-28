import { createHmac, timingSafeEqual } from 'crypto';

/** Razorpay said no, or could not be reached (status 0). */
export class RazorpayError extends Error {
  code: number;
  constructor(message: string, code: number) {
    super(message);
    this.name = 'RazorpayError';
    this.code = code;
  }
}

export const razorpayKeyId = () => process.env.RAZORPAY_KEY_ID?.trim() ?? '';
export const paymentsReady = () => Boolean(razorpayKeyId() && process.env.RAZORPAY_KEY_SECRET?.trim());

export async function razorpay<T>(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  if (!paymentsReady()) throw new RazorpayError('Razorpay keys are not set.', 0);
  const base = process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com/v1'; // the override is for tests
  let res: Response;
  try {
    res = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${razorpayKeyId()}:${process.env.RAZORPAY_KEY_SECRET!.trim()}`).toString('base64')}`,
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    });
  } catch {
    throw new RazorpayError('Razorpay could not be reached.', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new RazorpayError(data?.error?.description || `Razorpay answered ${res.status}.`, res.status);
  return data as T;
}

/** Compares in constant time, so a wrong value gives nothing away. An empty expected value never matches. */
export function sameSecret(given: string | null | undefined, expected: string | null | undefined) {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const hmac = (message: string, key: string) => createHmac('sha256', key).update(message).digest('hex');
