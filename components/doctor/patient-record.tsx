'use client';

import Loader from '@/components/loader';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { HistoryEntry } from '@/components/doctor/history';
import Segmented from '@/components/segmented';
import { ageSex, mobile } from '@/components/staff/visit-bits';
import { api, errorText } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/clinic-time';
import type { PrescriptionFull, Visit } from '@/lib/types/booking';

interface Data {
  patient: { id: string; name: string; phoneNumber: string };
  visits: Visit<PrescriptionFull>[];
}

export default function PatientRecord({ id }: { id: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);

  useEffect(() => {
    api<Data>(`/api/patients/${id}`)
      .then(setData)
      .catch((err) => setError(errorText(err)));
  }, [id]);

  if (error) return <p className="text-bad">{error}</p>;
  if (!data) return <Loader text="Opening the patient record…" />;

  // One mobile number can cover a family. Each person keeps a separate record.
  const nameOf = (v: Visit<unknown>) => v.bookedForName || data.patient.name;
  const people = [...new Set([data.patient.name, ...data.visits.map(nameOf)])].filter((n) => data.visits.some((v) => nameOf(v) === n));
  const who = person ?? people[0];
  const visits = data.visits.filter((v) => nameOf(v) === who);
  const active = visits.filter((v) => v.status === 'SCHEDULED' || v.status === 'CHECKED_IN');
  const past = visits.filter((v) => !active.includes(v));
  const known = visits.find((v) => v.dateOfBirth || v.gender);

  return (
    <>
      <Link href="/doctor/patients" className="text-sm text-soft hover:text-ink">
        All patients
      </Link>
      <h1 className="mt-2 text-[34px] font-medium leading-10">{who}</h1>
      <p className="tabular-nums text-soft">
        {[known ? ageSex(known) : '', mobile(data.patient.phoneNumber)].filter(Boolean).join(' · ')}
        {who !== data.patient.name ? ` (${data.patient.name}’s number)` : ''}
      </p>
      {people.length > 1 ? (
        <div className="mt-4 overflow-x-auto">
          <Segmented label="People on this number" value={who} onChange={setPerson} options={people.map((p) => ({ value: p, label: p }))} />
        </div>
      ) : null}

      {active.map((v) => (
        <div key={v.id} className="panel mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <p>
            {v.status === 'CHECKED_IN' ? `Waiting now, token ${v.tokenNumber}` : `Booked for ${formatDate(v.scheduledAt)}, ${formatTime(v.scheduledAt)}`}
          </p>
          <Link href={`/doctor/visits/${v.id}`} className="btn btn-primary">
            Open visit
          </Link>
        </div>
      ))}

      <h2 className="mb-3 mt-8 text-xl font-medium">History</h2>
      {past.length ? (
        <div className="panel divide-y divide-line">
          {past.map((v) => (
            <div key={v.id} className="p-5">
              <HistoryEntry v={v} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-soft">No earlier visits.</p>
      )}
    </>
  );
}
