import { SignJWT, jwtVerify } from 'jose';
import { connection, NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import type { UserWithProfile } from '@/lib/auth/user-payload';

const COOKIE = 'caresync_session';
const MAX_AGE = 60 * 60 * 24 * 14;

export type Role = 'PATIENT' | 'DOCTOR' | 'RECEPTIONIST' | 'CHEMIST';

function secret() {
  const value = process.env.SESSION_SECRET;
  if (value && value.length >= 32) return new TextEncoder().encode(value);
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET must be set to at least 32 characters.');
  }
  return new TextEncoder().encode('caresync-local-development-only-secret');
}

/** Adds the signed, httpOnly session cookie to a response. */
export async function withSession(res: NextResponse, userId: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE,
  });
  return res;
}

export function clearSession(res: NextResponse) {
  res.cookies.set(COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}

/** The signed-in user, read fresh from the database so role changes apply immediately. */
export async function getSessionUser(req: NextRequest): Promise<UserWithProfile | null> {
  const token = req.cookies.get(COOKIE)?.value;
  if (!token) return null;
  const key = secret();
  let id: string | undefined;
  try {
    id = (await jwtVerify(token, key, { algorithms: ['HS256'] })).payload.sub;
  } catch {
    return null;
  }
  if (!id) return null;
  return prisma.user.findUnique({ where: { id }, include: { doctorProfile: true } });
}

/** Thrown by route code; `handle` turns it into a JSON response. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function requireUser(req: NextRequest, ...roles: Role[]): Promise<UserWithProfile> {
  const user = await getSessionUser(req);
  if (!user) throw new ApiError('Please sign in to continue.', 401);
  if (roles.length && !roles.includes(user.role as Role)) {
    throw new ApiError('Your account does not have access to this.', 403);
  }
  return user;
}

export async function requireDoctor(req: NextRequest) {
  const user = await requireUser(req, 'DOCTOR');
  if (!user.doctorProfile) throw new ApiError('This doctor account has no profile yet.', 403);
  return { user, doctor: user.doctorProfile };
}

/** Runs a route body and maps known errors to readable responses, hiding everything else. */
export async function handle(label: string, body: () => Promise<Response>): Promise<Response> {
  await connection(); // API answers are always live, never prerendered at build time
  try {
    return await body();
  } catch (err) {
    if (err instanceof SyntaxError) {
      return NextResponse.json({ error: 'The request could not be read.' }, { status: 400 });
    }
    const status = (err as { status?: unknown })?.status;
    if (err instanceof Error && typeof status === 'number' && status < 500) {
      return NextResponse.json({ error: err.message }, { status });
    }
    console.error(`[${label}]`, err);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
