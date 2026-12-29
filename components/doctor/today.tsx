'use client';

import Loader from '@/components/loader';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import BookDialog from '@/components/staff/book-dialog';
import Token from '@/components/token';
import { StatusTag, VitalsLine, ageSex, visitName } from '@/components/staff/visit-bits';
import { api, errorText } from '@/lib/api';
import { useLatest } from '@/lib/hooks/use-latest';
import { usePoll } from '@/lib/hooks/use-poll';
import { clinicDate, formatDate, formatTime } from '@/lib/clinic-time';
import type { Visit } from '@/lib/types/booking';

/** Waiting patients first in token order, then the rest of the day by time. */
export function queueOrder(visits: Visit[]) {
  const waiting = visits.filter((v) => v.status === 'CHECKED_IN').sort((a, b) => (a.tokenNumber ?? 0) - (b.tokenNumber ?? 0));
  const later = visits.filter((v) => v.status === 'SCHEDULED');
  const done = visits.filter((v) => v.status === 'COMPLETED');
  return { waiting, later, done };
}

export default function Today() {
  const router = useRouter();
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const latest = useLatest();

  const load = useCallback(async () => {
    const newest = latest();
    try {
      const { appointments } = await api<{ appointments: Visit[] }>(`/api/appointments?date=${clinicDate()}`);
      if (!newest()) return; // an older answer must not replace a newer one
      setVisits(appointments);
      setError(null);
    } catch (err) {
      if (newest()) setError(errorText(err));
    }
  }, [latest]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void load();
  }, [load]);
  usePoll(load, 15_000);

  const { waiting, later, done } = queueOrder(visits ?? []);
  const [next, ...rest] = waiting;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[34px] font-medium leading-10">{formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
        <button type="button" className="btn btn-secondary" onClick={() => setAdding(true)}>
          Add a patient
        </button>
      </div>
      {error ? <p className="mt-4 text-bad">{error}</p> : null}

      {!visits ? (
        <p className="mt-8 text-soft">{error ? null : <Loader text="Getting today's visits ready…" />}</p>
      ) : (
        <>
          <section className="panel mt-6 flex flex-wrap items-center gap-x-6 gap-y-5 p-6">
            {next ? (
              <>
                <Token n={next.tokenNumber ?? 0} size="lg" />
                <div className="min-w-64 flex-1">
                  <p className="text-sm text-soft">Next patient</p>
                  <h2 className="text-2xl font-medium leading-8">{visitName(next)}</h2>
                  <p className="text-soft">{[ageSex(next), next.chiefComplaint].filter(Boolean).join(' · ')}</p>
                  <VitalsLine v={next} />
                </div>
                <Link href={`/doctor/visits/${next.id}`} className="btn btn-primary h-12 px-5 text-base">
                  Start visit
                </Link>
              </>
            ) : (
              <p className="text-soft">
                Nobody is waiting. {later.length ? 'Patients appear here when reception checks them in.' : 'There are no more visits booked for today.'}
              </p>
            )}
          </section>

          <Group title="Waiting" visits={rest} />
          <Group title="Later today" visits={later} />
          <Group title="Seen today" visits={done} />
        </>
      )}
      {adding ? (
        <BookDialog
          onClose={() => setAdding(false)}
          onBooked={(a) => {
            setAdding(false);
            // Someone added as "here now" goes straight to their visit.
            if (a.tokenNumber) router.push(`/doctor/visits/${a.id}`);
            else void load();
          }}
        />
      ) : null}
    </>
  );
}

function Group({ title, visits }: { title: string; visits: Visit[] }) {
  // Kept on screen when empty: the list refreshes on a timer, and a group that
  // appears or disappears would move everything below it.
  return (
    <section className="mt-8">
      <h2 className="mb-2 flex items-baseline gap-2 text-xl font-medium">
        {title} <span className="text-sm font-normal tabular-nums text-muted">{visits.length}</span>
      </h2>
      {!visits.length ? <p className="panel px-5 py-4 text-sm text-soft">None right now</p> : null}
      <ul className={`panel stagger divide-y divide-line ${visits.length ? '' : 'hidden'}`}>
        {visits.map((v) => (
          <li key={v.id} className="flex items-center transition-colors duration-150 hover:bg-raised/60">
            <Link href={`/doctor/visits/${v.id}`} className="flex min-h-16 min-w-0 flex-1 items-center gap-4 px-5 py-3">
              <span className="w-11 shrink-0">{v.tokenNumber ? <Token n={v.tokenNumber} /> : null}</span>
              <span className="w-20 shrink-0 text-sm tabular-nums text-soft">{formatTime(v.scheduledAt)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{visitName(v)}</span>
                <span className="block truncate text-sm text-soft">{[ageSex(v), v.chiefComplaint].filter(Boolean).join(' · ')}</span>
              </span>
              {v.status === 'COMPLETED' && v.prescription?.status !== 'ISSUED' ? (
                <span className="text-sm text-muted">No prescription</span>
              ) : (
                <StatusTag status={v.status} />
              )}
            </Link>
            {v.status === 'SCHEDULED' && v.appointmentType === 'ONLINE' && v.meetLink ? (
              <a className="btn btn-secondary mr-5 h-8 px-3" href={v.meetLink} target="_blank" rel="noopener noreferrer">
                Join call
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
