'use client';

import { useRouter } from 'next/navigation';
import OtherSignIns from '@/components/other-sign-ins';
import PhoneAuth from '@/components/phone-auth';

export default function PatientAuthPage({ title, mode }: { title: string; mode: 'LOGIN' | 'SIGNUP' }) {
  const router = useRouter();
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
      <div className="mx-auto w-full max-w-sm px-6 pt-16 sm:pt-24">
        <h1 className="mb-6 text-[34px] font-medium leading-10">{title}</h1>
        <PhoneAuth role="PATIENT" allowSignup initialMode={mode} onDone={() => router.replace('/')} />
      </div>
      <OtherSignIns except="PATIENT" />
    </div>
  );
}
