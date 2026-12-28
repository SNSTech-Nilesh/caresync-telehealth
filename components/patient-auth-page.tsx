'use client';

import { useRouter } from 'next/navigation';
import PhoneAuth from '@/components/phone-auth';

export default function PatientAuthPage({ title, mode }: { title: string; mode: 'LOGIN' | 'SIGNUP' }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-sm px-6 py-16 sm:py-24">
      <h1 className="mb-6 text-[28px] font-medium leading-9">{title}</h1>
      <PhoneAuth role="PATIENT" allowSignup initialMode={mode} onDone={() => router.replace('/')} />
    </div>
  );
}
