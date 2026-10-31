import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding initial doctor and schedule data...');

  // 1. Create or upsert Doctor User
  const doctorUser = await prisma.user.upsert({
    where: { phoneNumber: '+919876543210' },
    update: {},
    create: {
      phoneNumber: '+919876543210',
      name: 'Dr. Priya Sharma',
      role: 'DOCTOR',
    },
  });

  // 2. Create or upsert Doctor Profile
  const doctorProfile = await prisma.doctorProfile.upsert({
    where: { userId: doctorUser.id },
    update: {},
    create: {
      userId: doctorUser.id,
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

  // 3. Create Weekly Schedules (Monday to Saturday, 09:00 - 17:00)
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

  // 4. Create sample Patient User
  const patientUser = await prisma.user.upsert({
    where: { phoneNumber: '+919876500001' },
    update: {},
    create: {
      phoneNumber: '+919876500001',
      name: 'Rahul Verma',
      role: 'PATIENT',
    },
  });

  // 5. Create a sample upcoming appointment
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

  console.log('Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
