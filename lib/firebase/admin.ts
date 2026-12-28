import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

// Service account JSON from Firebase console → Project settings → Service accounts → Generate new private key.
// Store the whole JSON file contents as one environment variable: FIREBASE_SERVICE_ACCOUNT_KEY.
function adminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY is not set');
  }
  const serviceAccount = JSON.parse(raw);
  return initializeApp({ credential: cert(serviceAccount) });
}

let cached: Auth | null = null;

export function adminAuth(): Auth {
  if (!cached) cached = getAuth(adminApp());
  return cached;
}
