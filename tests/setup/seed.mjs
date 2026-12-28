// One doctor who works all day, every day, in short visits, so each test can have times of its own.
import { PrismaClient } from '@prisma/client';

export async function seed(url) {
  if (!url.includes('@127.0.0.1:')) throw new Error('Tests only ever write to a database on this computer.');
  const db = new PrismaClient({ datasourceUrl: url });
  await db.user.create({
    data: {
      name: 'Dr Meera Iyer',
      phoneNumber: '+919000000001',
      role: 'DOCTOR',
      doctorProfile: {
        create: {
          fullName: 'Dr Meera Iyer',
          specialization: 'General physician',
          qualifications: 'MBBS, MD',
          registrationNumber: 'KA-12345',
          clinicName: 'CareSync Clinic',
          clinicPhone: '080 4000 0000',
          clinicAddress: '12 Lake Road, Bengaluru',
          consultationFee: 500,
          slotDurationMinutes: 5,
          schedules: { create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startTime: '00:00', endTime: '23:55' })) },
        },
      },
    },
  });
  await db.user.create({ data: { name: 'Front Desk', phoneNumber: '+919000000002', role: 'RECEPTIONIST' } });
  await db.user.create({ data: { name: 'Chemist Counter', phoneNumber: '+919000000003', role: 'CHEMIST' } });
  // Hands every test a time nobody else uses, however many tests run at once.
  await db.$executeRawUnsafe('CREATE SEQUENCE test_slot');
  await db.$executeRawUnsafe('CREATE SEQUENCE test_phone');
  await db.$disconnect();
}
