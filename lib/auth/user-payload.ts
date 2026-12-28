import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@prisma/client';

export type UserWithProfile = Prisma.UserGetPayload<{ include: { doctorProfile: true } }>;

/** Shape the client stores in localStorage after a successful sign-in or sign-up. */
export async function toAuthPayload(user: UserWithProfile) {
  let username: string | undefined;
  if (user.doctorProfile) {
    try {
      const rows = await prisma.$queryRaw<{ username: string | null }[]>`
        SELECT username FROM "DoctorProfile" WHERE id = ${user.doctorProfile.id} LIMIT 1
      `;
      username = rows?.[0]?.username ?? undefined;
    } catch (_) {}
  }

  return {
    id: user.id,
    phoneNumber: user.phoneNumber,
    name: user.name,
    role: user.role,
    doctorId: user.doctorProfile?.id,
    username,
  };
}
