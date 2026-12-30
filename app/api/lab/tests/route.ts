import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, handle, readJson, requireUser } from '@/lib/auth/session';
import { labOf, cleanTest } from '@/lib/lab/server';
import { parseRupees, parseHours } from '@/lib/lab/money';

/** The laboratory's own price list: each test it does, what it charges and how long it takes. */
export async function GET(req: NextRequest) {
  return handle('Lab tests GET', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await labOf(user.id);
    const tests = await prisma.labTest.findMany({
      where: { labId: lab.id },
      orderBy: { testName: 'asc' },
      select: { id: true, testName: true, price: true, turnaroundHours: true },
    });
    return NextResponse.json({ tests });
  });
}

/** Adds a test to the lab's list. Doctors can send only the tests that are on it. */
export async function POST(req: NextRequest) {
  return handle('Lab tests POST', async () => {
    const user = await requireUser(req, 'LAB');
    const lab = await labOf(user.id);
    const body = await readJson(req);
    const testName = cleanTest(body.testName);
    if (!testName) throw new ApiError('Enter the test’s name.');
    const existing = await prisma.labTest.findUnique({ where: { labId_testName: { labId: lab.id, testName } }, select: { id: true } });
    if (existing) throw new ApiError(`${testName} is already on your list.`);
    const test = await prisma.labTest.create({
      data: { labId: lab.id, testName, price: parseRupees(body.price), turnaroundHours: parseHours(body.turnaroundHours) },
      select: { id: true, testName: true, price: true, turnaroundHours: true },
    });
    return NextResponse.json({ test });
  });
}
