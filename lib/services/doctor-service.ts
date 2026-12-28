import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { getPrimaryDoctor } from '@/lib/services/booking-service';
import type { DoctorProfileView } from '@/lib/types/booking';

/** The clinic's doctor as shown on the public site and in the staff screens, or the doctor with this id. */
export async function getPublicDoctor(id?: string): Promise<DoctorProfileView | null> {
  const include = { schedules: { orderBy: { dayOfWeek: 'asc' } } } satisfies Prisma.DoctorProfileInclude;
  const d = id ? await prisma.doctorProfile.findUnique({ where: { id }, include }) : await getPrimaryDoctor(include);
  if (!d) return null;
  return {
    id: d.id,
    fullName: d.fullName,
    qualifications: d.qualifications,
    registrationNumber: d.registrationNumber,
    specialization: d.specialization,
    bio: d.bio,
    clinicName: d.clinicName,
    clinicPhone: d.clinicPhone,
    clinicAddress: d.clinicAddress,
    consultationFee: d.consultationFee,
    slotDurationMinutes: d.slotDurationMinutes,
    isOnlineEnabled: d.isOnlineEnabled,
    isOfflineEnabled: d.isOfflineEnabled,
    schedules: d.schedules.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
  };
}
