import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getPublicDoctor } from '@/lib/services/doctor-service';
import BookingsPage from '@/components/site/bookings-page';

export const metadata: Metadata = { title: 'Bookings' };

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-[calc(100dvh-64px)]" aria-busy="true" />}>
      <Bookings />
    </Suspense>
  );
}

async function Bookings() {
  await connection();
  const doctor = await getPublicDoctor();
  if (!doctor) return <p className="mx-auto max-w-6xl px-6 py-24 text-soft">The clinic has not been set up yet.</p>;
  return <BookingsPage doctor={doctor} />;
}
