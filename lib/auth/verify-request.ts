import { verifyFirebaseIdToken } from '@/lib/firebase/verify-id-token';

export interface VerifiedPhone {
  phoneNumber: string;
  uid: string;
}

/**
 * Reads "Authorization: Bearer <Firebase ID token>" and returns the phone number
 * Firebase verified for that user. Returns null if the token is missing or invalid.
 */
export async function verifyFirebasePhone(req: Request): Promise<VerifiedPhone | null> {
  const header = req.headers.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  try {
    const user = await verifyFirebaseIdToken(match[1]);
    if (!user.phoneNumber) return null;
    return { phoneNumber: user.phoneNumber, uid: user.uid };
  } catch (_) {
    return null;
  }
}
