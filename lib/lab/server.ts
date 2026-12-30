import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { ApiError } from '@/lib/auth/session';

export const MAX_REPORT_BYTES = 8_000_000;

/** Reads the first bytes, so a renamed file cannot pass as a PDF or a picture. */
export function reportType(data: Uint8Array): 'application/pdf' | 'image/jpeg' | 'image/png' | null {
  const [a, b, c, d] = data;
  if (a === 0x25 && b === 0x50 && c === 0x44 && d === 0x46) return 'application/pdf'; // %PDF
  if (a === 0xff && b === 0xd8 && c === 0xff) return 'image/jpeg';
  if (a === 0x89 && b === 0x50 && c === 0x4e && d === 0x47) return 'image/png';
  return null;
}

const EXTENSION = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' } as const;

/** A file name safe to put in a download header, ending with the right extension for the type. */
export function reportName(original: string, type: keyof typeof EXTENSION, testName: string): string {
  const base = (original.replace(/\.[^.]*$/, '') || testName).replace(/[^A-Za-z0-9 _-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 80);
  return `${base || 'report'}.${EXTENSION[type]}`;
}

/** Lab staff only see their own lab. Throws when the account has no lab yet. */
export async function labOf(userId: string) {
  const lab = await prisma.lab.findUnique({ where: { userId }, select: { id: true, name: true } });
  if (!lab) throw new ApiError('This laboratory account is not linked to a lab yet. Ask the doctor to set it up.', 403);
  return lab;
}

/** A test name as the doctor typed it: trimmed, single spaces. */
export const cleanTest = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, 120) : '');

export function testList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map(cleanTest).filter(Boolean))].slice(0, 60);
}

export const LAB_SELECT = {
  id: true,
  name: true,
  address: true,
  phone: true,
  user: { select: { phoneNumber: true } },
  tests: { select: { testName: true }, orderBy: { testName: 'asc' } },
} satisfies Prisma.LabSelect;

type LabRow = Prisma.LabGetPayload<{ select: typeof LAB_SELECT }>;

export const labView = (lab: LabRow) => ({
  id: lab.id,
  name: lab.name,
  address: lab.address,
  phone: lab.phone,
  mobile: lab.user?.phoneNumber ?? null,
  tests: lab.tests.map((t) => t.testName),
});
