'use client';

import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  type ConfirmationResult,
} from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase/client';

// Firebase Phone Auth sends the SMS itself, so the app never generates or checks codes.
let verifier: RecaptchaVerifier | null = null;
let verifierContainer: HTMLDivElement | null = null;
let confirmation: ConfirmationResult | null = null;

function resetVerifier() {
  try {
    verifier?.clear();
  } catch (_) {}
  verifierContainer?.remove();
  verifier = null;
  verifierContainer = null;
}

function getVerifier() {
  if (!verifier) {
    // Invisible reCAPTCHA is required by Firebase to send SMS (bot protection).
    verifierContainer = document.createElement('div');
    verifierContainer.id = 'caresync-recaptcha';
    document.body.appendChild(verifierContainer);
    verifier = new RecaptchaVerifier(getFirebaseAuth(), verifierContainer, { size: 'invisible' });
  }
  return verifier;
}

/** Loads the bot check ahead of time. It is the slowest part of sending a code. */
export async function preparePhoneCode(): Promise<void> {
  try {
    await getVerifier().render();
  } catch (err) {
    resetVerifier();
    throw err;
  }
}

/** Sends an SMS code to an E.164 number (e.g. +919876543210). */
export async function sendPhoneCode(e164: string): Promise<void> {
  const auth = getFirebaseAuth();
  try {
    confirmation = await signInWithPhoneNumber(auth, e164, getVerifier());
  } catch (err) {
    // A failed reCAPTCHA or send leaves the verifier unusable; rebuild it on the next attempt.
    resetVerifier();
    confirmation = null;
    throw err;
  }
}

/** Confirms the SMS code and returns a Firebase ID token for the server. */
export async function confirmPhoneCode(code: string): Promise<string> {
  if (!confirmation) {
    throw new Error('Please request a new verification code first.');
  }
  const credential = await confirmation.confirm(code);
  return credential.user.getIdToken();
}

/** Forgets the pending SMS request, e.g. when the user changes their number. */
export function cancelPhoneCode() {
  confirmation = null;
  resetVerifier();
}

const FIREBASE_MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'That mobile number is not valid.',
  'auth/missing-phone-number': 'Please enter your mobile number.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/quota-exceeded': 'SMS limit reached for now. Please try again later.',
  'auth/invalid-verification-code': 'The code you entered is incorrect.',
  'auth/code-expired': 'This code has expired. Please request a new one.',
  'auth/captcha-check-failed': 'Verification check failed. Please try again.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
};

/** Human-readable message for Firebase Auth or server errors. */
export function authErrorMessage(err: unknown): string {
  const code = (err as { code?: unknown })?.code;
  if (typeof code === 'string' && FIREBASE_MESSAGES[code]) return FIREBASE_MESSAGES[code];
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}

/** Signs out of Firebase on this device. */
export async function signOutFirebase() {
  try {
    await signOut(getFirebaseAuth());
  } catch (_) {}
}
