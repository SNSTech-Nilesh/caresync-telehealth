import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
dotenv.config();

const prisma = new PrismaClient();

const ddlStatements = [
  `CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`,

  `CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "phoneNumber" TEXT UNIQUE NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'PATIENT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`,

  `CREATE TABLE IF NOT EXISTS "DoctorProfile" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "userId" TEXT UNIQUE NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "username" TEXT UNIQUE,
    "fullName" TEXT NOT NULL,
    "specialization" TEXT NOT NULL,
    "bio" TEXT,
    "consultationFee" INTEGER NOT NULL DEFAULT 500,
    "slotDurationMinutes" INTEGER NOT NULL DEFAULT 20,
    "clinicAddress" TEXT NOT NULL DEFAULT '101, CareSync Health Plaza, Indiranagar, Bengaluru',
    "isOnlineEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isOfflineEnabled" BOOLEAN NOT NULL DEFAULT true,
    "googleCalendarEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`,

  `CREATE TABLE IF NOT EXISTS "DoctorSchedule" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "doctorId" TEXT NOT NULL REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "isOnline" BOOLEAN NOT NULL DEFAULT true,
    "isOffline" BOOLEAN NOT NULL DEFAULT true
  );`,

  `CREATE TABLE IF NOT EXISTS "Appointment" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "patientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "doctorId" TEXT NOT NULL REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "appointmentType" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 20,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "meetLink" TEXT,
    "chiefComplaint" TEXT,
    "aiSymptomSummary" TEXT,
    "doctorNotes" TEXT,
    "source" TEXT NOT NULL DEFAULT 'WEB',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`,

  `CREATE TABLE IF NOT EXISTS "OtpVerification" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "phoneNumber" TEXT NOT NULL,
    "otp" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'PATIENT',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`,

  `CREATE TABLE IF NOT EXISTS "WhatsAppSession" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "fromNumber" TEXT UNIQUE NOT NULL,
    "step" TEXT NOT NULL DEFAULT 'INIT',
    "tempData" TEXT,
    "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`
];

async function setup() {
  console.log('🚀 Connecting to Supabase PostgreSQL...');

  // 1. Create Tables
  console.log('Creating tables in Supabase...');
  for (const sql of ddlStatements) {
    await prisma.$executeRawUnsafe(sql);
  }
  console.log('✅ All tables verified in Supabase!');

  // 2. Seed Dr. Priya Sharma
  console.log('🌱 Seeding Dr. Priya Sharma profile...');

  const doctorUser = await prisma.user.upsert({
    where: { phoneNumber: '+919876543210' },
    update: { name: 'Dr. Priya Sharma, MD' },
    create: {
      phoneNumber: '+919876543210',
      name: 'Dr. Priya Sharma, MD',
      role: 'DOCTOR',
    },
  });

  const doctorProfile = await prisma.doctorProfile.upsert({
    where: { userId: doctorUser.id },
    update: { username: 'drpriyasharma' },
    create: {
      userId: doctorUser.id,
      username: 'drpriyasharma',
      fullName: 'Dr. Priya Sharma, MD',
      specialization: 'General Medicine & Cardiology',
      bio: 'Over 12 years of clinical experience specializing in preventive cardiology, hypertension, and primary care teleconsultations.',
      consultationFee: 500,
      slotDurationMinutes: 20,
      clinicAddress: 'Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru',
      isOnlineEnabled: true,
      isOfflineEnabled: true,
      googleCalendarEmail: 'dr.priyasharma@gmail.com',
    },
  });

  // 3. Weekly Schedules (Mon - Sat)
  for (let day = 1; day <= 6; day++) {
    const existing = await prisma.doctorSchedule.findFirst({
      where: { doctorId: doctorProfile.id, dayOfWeek: day },
    });
    if (!existing) {
      await prisma.doctorSchedule.create({
        data: {
          doctorId: doctorProfile.id,
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '17:00',
          isOnline: true,
          isOffline: true,
        },
      });
    }
  }

  // 4. Sample Patient
  const patientUser = await prisma.user.upsert({
    where: { phoneNumber: '+919876500001' },
    update: {},
    create: {
      phoneNumber: '+919876500001',
      name: 'Rahul Verma',
      role: 'PATIENT',
    },
  });

  // 5. Sample Appointment
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);

  const existingAppt = await prisma.appointment.findFirst({
    where: { patientId: patientUser.id, doctorId: doctorProfile.id },
  });

  if (!existingAppt) {
    await prisma.appointment.create({
      data: {
        patientId: patientUser.id,
        doctorId: doctorProfile.id,
        appointmentType: 'ONLINE',
        scheduledAt: tomorrow,
        durationMinutes: 20,
        status: 'SCHEDULED',
        meetLink: 'https://meet.google.com/xyz-care-sync',
        chiefComplaint: 'Mild chest tightness and high blood pressure follow-up',
        aiSymptomSummary: 'Patient reports intermittent chest tightness for 3 days; requesting medication review for hypertension.',
        source: 'WEB',
      },
    });
  }

  console.log('🎉 Supabase setup & seeding completed successfully!');
}

setup()
  .catch((err) => {
    console.error('Setup failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
