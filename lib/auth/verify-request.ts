import { adminAuth } from '@/lib/firebase/admin';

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
    const decoded = await adminAuth().verifyIdToken(match[1]);
    if (!decoded.phone_number) return null;
    return { phoneNumber: decoded.phone_number, uid: decoded.uid };
  } catch (_) {
    return null;
  }
}
