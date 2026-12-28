import { Suspense } from 'react';
import { connection } from 'next/server';
import { getPublicDoctor } from '@/lib/services/doctor-service';
import DoctorHero from '@/components/site/doctor-hero';
import AboutDoctor from '@/components/site/about-doctor';
import Fees from '@/components/site/fees';
import VisitSteps from '@/components/site/visit-steps';
import Questions from '@/components/site/questions';
import ClinicSection from '@/components/site/clinic-section';
import BookingAndVisits from '@/components/site/booking-and-visits';

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-[calc(100dvh-64px)]" aria-busy="true" />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await connection();
  const doctor = await getPublicDoctor();
  if (!doctor) {
    return <p className="mx-auto max-w-6xl px-6 py-24 text-soft">The clinic has not been set up yet.</p>;
  }
  return (
    <>
      <DoctorHero doctor={doctor} />
      <BookingAndVisits doctor={doctor} />
      <AboutDoctor doctor={doctor} />
      <Fees doctor={doctor} />
      <VisitSteps />
      <Questions />
      <ClinicSection doctor={doctor} />
    </>
  );
}
