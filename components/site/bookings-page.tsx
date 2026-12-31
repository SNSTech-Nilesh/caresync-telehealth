'use client';

import { useState } from 'react';
import Link from 'next/link';
import MyVisits from '@/components/site/my-visits';
import LabReports from '@/components/site/lab-reports';
import DeleteData from '@/components/site/delete-data';
import { useAuth } from '@/lib/hooks/use-auth';
import type { DoctorProfileView } from '@/lib/types/booking';

export default function BookingsPage({ doctor }: { doctor: DoctorProfileView }) {
  const { user, loading } = useAuth();
  const [version, setVersion] = useState(0);
  const patient = user?.role === 'PATIENT';

  return (
    <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
      <h1 className="rise text-[42px] font-medium leading-[50px] tracking-[-0.01em] sm:text-[52px] sm:leading-[60px]">Bookings</h1>
      {loading ? null : !patient ? (
        <div className="rise panel mt-8 max-w-xl p-6">
          <p className="text-xl font-medium">Sign in to see your bookings</p>
          <p className="mt-2 text-soft">Use the mobile number you booked with.</p>
          <Link className="btn btn-primary mt-6 h-11" href="/login">
            Sign in
          </Link>
        </div>
      ) : (
        <>
          <div className="rise mt-8">
            <MyVisits doctor={doctor} version={version} onChanged={() => setVersion((v) => v + 1)} />
          </div>
          <LabReports version={version} />
          <div className="mt-20 border-t border-line pt-6">
            <DeleteData />
          </div>
        </>
      )}
    </div>
  );
}
