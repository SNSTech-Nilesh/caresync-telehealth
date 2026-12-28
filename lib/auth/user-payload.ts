import type { Prisma } from '@prisma/client';

export type UserWithProfile = Prisma.UserGetPayload<{ include: { doctorProfile: true } }>;

/** Shape the client stores in localStorage after a successful sign-in or sign-up. */
export function toAuthPayload(user: UserWithProfile) {
  return {
    id: user.id,
    phoneNumber: user.phoneNumber,
    name: user.name,
    role: user.role,
    doctorId: user.doctorProfile?.id,
    username: user.doctorProfile?.username ?? undefined,
  };
}
