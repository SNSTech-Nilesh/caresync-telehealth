import { createHmac } from 'node:crypto';
import { expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { importJWK, SignJWT } from 'jose';
import { addDays, clinicDate, clinicInstant } from '@/lib/clinic-time';
import { BASE, DATABASE_URL, env, PAY, PROJECT, SESSION_SECRET } from './setup/env.mjs';
import { readKeys } from './setup/keys.mjs';

export { BASE };
export const db = new PrismaClient({ datasourceUrl: `${DATABASE_URL}?connection_limit=3` });

/* People */

export interface Person {
  id: string;
  name: string;
  phoneNumber: string;
  role: string;
  doctorId?: string;
  cookie: string;
}

const next = async (seq: 'test_slot' | 'test_phone') =>
  Number((await db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT nextval('${seq}') AS n`))[0].n);

export const session = (id: string, expires: string | number = '1h', secret = SESSION_SECRET) =>
  new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(id).setIssuedAt().setExpirationTime(expires).sign(new TextEncoder().encode(secret));

async function person(u: { id: string; name: string; phoneNumber: string; role: string }, doctorId?: string): Promise<Person> {
  return { id: u.id, name: u.name, phoneNumber: u.phoneNumber, role: u.role, doctorId, cookie: await session(u.id) };
}

export const newPhone = async () => `+918${String(await next('test_phone')).padStart(9, '0')}`;
const FIRST = ['Asha', 'Ravi', 'Meena', 'Kiran', 'Farah', 'Joseph', 'Lakshmi', 'Imran'];
/** Letters only, so a name can be searched for and never looks like a phone number. */
export const newName = async () => {
  const n = await next('test_phone');
  const tail = [...String(n)].map((d) => 'abcdefghij'[Number(d)]).join('');
  return `${FIRST[n % FIRST.length]} Q${tail}x`;
};

export async function patient(name?: string): Promise<Person> {
  return person(await db.user.create({ data: { name: name ?? (await newName()), phoneNumber: await newPhone(), role: 'PATIENT' } }));
}
const seeded = new Map<string, Promise<Person>>();
const seededStaff = (phoneNumber: string) => {
  if (!seeded.has(phoneNumber)) {
    seeded.set(
      phoneNumber,
      db.user.findUniqueOrThrow({ where: { phoneNumber }, include: { doctorProfile: true } }).then((u) => person(u, u.doctorProfile?.id))
    );
  }
  return seeded.get(phoneNumber)!;
};
export const doctor = () => seededStaff('+919000000001');
export const reception = () => seededStaff('+919000000002');
export const chemist = () => seededStaff('+919000000003');

/** A second doctor, for checking that one doctor never sees another's patients. */
export async function otherDoctor() {
  const u = await db.user.create({
    data: {
      name: 'Dr Second',
      phoneNumber: await newPhone(),
      role: 'DOCTOR',
      doctorProfile: {
        create: { fullName: 'Dr Second', specialization: 'Dentist', slotDurationMinutes: 30, schedules: { create: { dayOfWeek: 1, startTime: '09:00', endTime: '10:15' } } },
      },
    },
    include: { doctorProfile: true },
  });
  return person(u, u.doctorProfile!.id);
}

/** The proof Firebase gives after someone types the right SMS code. */
export async function firebaseToken(phone: string | undefined, over: { aud?: string; iss?: string; exp?: string | number; sub?: string } = {}) {
  return new SignJWT(phone ? { phone_number: phone } : {})
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setSubject(over.sub ?? `uid-${phone}`)
    .setIssuedAt()
    .setIssuer(over.iss ?? `https://securetoken.google.com/${PROJECT}`)
    .setAudience(over.aud ?? PROJECT)
    .setExpirationTime(over.exp ?? '1h')
    .sign(await importJWK(readKeys().priv, 'RS256'));
}

/* Calls */

export interface Reply {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test checks the shape it needs
  json: any;
  text: string;
  headers: Headers;
}

export async function call(who: Person | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> {
  const form = body instanceof FormData;
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(who ? { cookie: `caresync_session=${who.cookie}` } : {}),
      ...(body !== undefined && !form ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : form ? body : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text, headers: res.headers };
}

/** Calls that must work. */
export async function ok(...args: Parameters<typeof call>) {
  const r = await call(...args);
  expect(r.status, `${args[1]} ${args[2]} answered ${r.text.slice(0, 200)}`).toBe(200);
  return r.json;
}
/** Calls that must be refused with a message a person can read. */
export async function refused(status: number, message: RegExp | null, ...args: Parameters<typeof call>) {
  const r = await call(...args);
  expect(r.status, `${args[1]} ${args[2]} answered ${r.text.slice(0, 200)}`).toBe(status);
  if (message) expect(r.json?.error).toMatch(message);
  return r.json;
}

/* Times */

/** A free time at least two days away that no other test uses. */
export async function slot() {
  const n = await next('test_slot');
  const minutes = (n % 280) * 5;
  const hhmm = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return clinicInstant(addDays(clinicDate(), 2 + Math.floor(n / 280)), hhmm).toISOString();
}
export const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000);

/* Things most tests start from */

export type VisitData = Partial<Parameters<typeof db.appointment.create>[0]['data']>;

/** A visit written straight to the database, so a test can start from any state. Today by default. */
export async function visit(p: Person, data: Record<string, unknown> = {}) {
  const d = await doctor();
  return db.appointment.create({
    data: {
      bookingCode: `T${(await next('test_phone')).toString(36).toUpperCase().padStart(6, 'X')}`,
      patientId: p.id,
      bookedForName: p.name,
      relation: 'Self',
      doctorId: d.doctorId!,
      appointmentType: 'OFFLINE',
      scheduledAt: new Date(),
      durationMinutes: 5,
      ...data,
    },
  });
}
export const getVisit = (id: string) => db.appointment.findUniqueOrThrow({ where: { id }, include: { prescription: { include: { items: true } }, payments: true } });

export const hold = async (p: Person, over: Record<string, unknown> = {}) =>
  (await ok(p, 'POST', '/api/bookings', { scheduledAt: await slot(), appointmentType: 'OFFLINE', ...over })).pending as {
    id: string;
    orderId: string;
    scheduledAt: string;
    heldUntil: string;
    rupees: number;
    amount: number;
    keyId: string;
  };

const gateway = async (path: string, body?: unknown) =>
  (await fetch(PAY + path, body ? { method: 'POST', body: JSON.stringify(body) } : undefined)).json();
export const payGateway = (id: string, over: Record<string, unknown> = {}) => gateway('/_pay', { id, ...over }) as Promise<{ id: string; amount: number }>;
export const refundsOf = (paymentId: string) => gateway(`/_refunds/${paymentId}`) as Promise<{ amount: number }[]>;
export const gatewayLink = (id: string) => gateway(`/_link/${id}`);
export const breakGateway = (amount: number, what: 'down' | 'refund' | '') => gateway('/_break', { amount, what });

export const receipt = (order: string, payment: string, secret = env.RAZORPAY_KEY_SECRET) => ({
  razorpay_order_id: order,
  razorpay_payment_id: payment,
  razorpay_signature: createHmac('sha256', secret).update(`${order}|${payment}`).digest('hex'),
});

/** Holds a time, pays for it and returns the booked visit. */
export async function paidVisit(p: Person, over: Record<string, unknown> = {}) {
  const h = await hold(p, over);
  const pay = await payGateway(h.orderId);
  const r = await ok(p, 'POST', `/api/bookings/${h.id}`, receipt(h.orderId, pay.id));
  expect(r.state).toBe('BOOKED');
  return { hold: h, pay, visit: r.appointment as { id: string; meetLink: string | null; bookingCode: string; feeDue: boolean } };
}

export const MEDICINE = { name: 'Tab. Paracetamol 500 mg', frequency: '1-0-1', timing: 'After food', duration: '5 days', note: '' };
export const newMedicine = async () => `Tab. Testamol ${(await newName()).split(' ')[1]} 5 mg`;

/** A sent prescription for these medicines. */
export async function prescription(p: Person, items: Record<string, unknown>[], data: Record<string, unknown> = {}) {
  const v = await visit(p, { status: 'CHECKED_IN', tokenNumber: 500, ...data });
  const { prescription: rx } = await ok(await doctor(), 'PUT', `/api/appointments/${v.id}/prescription`, { items, issue: true });
  return { visit: v, id: rx.id as string, number: rx.number as number };
}
export async function stock(name: string, over: Record<string, unknown> = {}) {
  await ok(await chemist(), 'POST', '/api/chemist/stock', { name, form: 'TABLET', batchNo: 'B1', expiry: `${new Date().getFullYear() + 2}-06`, packs: 5, unitsPerPack: 10, packPrice: 50, lowAt: 5, ...over });
  return db.medicine.findFirstOrThrow({ where: { name }, include: { batches: true } });
}
export const rxFor = async (id: string) => (await ok(await chemist(), 'GET', `/api/chemist/prescriptions/${id}`)).prescription;

/** The smallest real picture, and files that only pretend to be one. */
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
export const picture = (kind: string, data: Uint8Array = PNG, name = 'a.png', type = 'image/png') => {
  const f = new FormData();
  f.set('kind', kind);
  f.set('file', new File([new Uint8Array(data)], name, { type }));
  return f;
};
