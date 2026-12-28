import { createRemoteJWKSet, jwtVerify } from 'jose';

// Google's public keys for Firebase Auth ID tokens.
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

export interface VerifiedFirebaseUser {
  uid: string;
  phoneNumber?: string;
}

/**
 * Verifies a Firebase Auth ID token without the Firebase Admin SDK.
 * Checks the signature (Google's public keys), issuer, audience and expiry.
 * Throws if the token is invalid.
 */
export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set');
  }

  const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ['RS256'],
  });

  if (!payload.sub) {
    throw new Error('Firebase token has no subject');
  }

  return {
    uid: payload.sub,
    phoneNumber: typeof payload.phone_number === 'string' ? payload.phone_number : undefined,
  };
}
