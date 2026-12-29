'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useState } from 'react';
import Token from '@/components/token';
import { rxNumber } from '@/lib/prescription/frequency';
import { api, errorText, openPdf } from '@/lib/api';
import { useLatest } from '@/lib/hooks/use-latest';
import { usePoll } from '@/lib/hooks/use-poll';
import { formatDate, formatTime } from '@/lib/clinic-time';
import { refundable, REFUND_HOURS } from '@/lib/payments/rules';
import { mapsUrl, rupees } from '@/lib/hours';
import ChangeVisit from '@/components/site/change-visit';
import { useAuth } from '@/lib/hooks/use-auth';
import type { DoctorProfileView, Visit } from '@/lib/types/booking';

/** What happened to the fee of a cancelled visit. */
function refundText(v: Visit) {
  const paid = v.payments?.[0];
  if (!paid || v.status !== 'CANCELLED') return null;
  const amount = rupees(Math.round(paid.amount / 100));
  if (paid.status === 'PAID') return `${amount} not refunded, cancelled late`;
  return paid.status === 'REFUNDED' ? `${amount} refunded` : `${amount} refund on its way`;
}

const ENDED: Record<string, string> = { COMPLETED: 'Seen', CANCELLED: 'Cancelled', NO_SHOW: 'Missed' };

export default function MyVisits({ doctor, version, onChanged, onVisits }: { doctor: DoctorProfileView; version: number; onChanged: () => void; onVisits: (visits: Visit[]) => void }) {
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { logout } = useAuth();

  const latest = useLatest();
  const load = useCallback(async () => {
    const newest = latest();
    try {
      const { appointments } = await api<{ appointments: Visit[] }>('/api/appointments');
      if (!newest()) return;
      setVisits(appointments);
      onVisits(appointments);
      setError(null);
    } catch (err) {
      if (newest()) setError(errorText(err));
    }
  }, [latest, onVisits]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void load();
  }, [load, version]);
  usePoll(load, 30_000);

  const cancel = async (v: Visit) => {
    const fee = rupees(v.feeAmount ?? 0);
    const money =
      v.paymentMethod !== 'RAZORPAY'
        ? ''
        : refundable(v.scheduledAt)
          ? ` Your ${fee} will be refunded in full.`
          : ` It is less than ${REFUND_HOURS} hours before the visit, so your ${fee} will not be refunded.`;
    if (!confirm(`Cancel the visit on ${formatDate(v.scheduledAt)} at ${formatTime(v.scheduledAt)}?${money}`)) return;
    try {
      await api(`/api/appointments/${v.id}`, { method: 'PATCH', body: { status: 'CANCELLED' } });
      onChanged();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const deleteData = async () => {
    setError(null);
    setDeleting(true);
    try {
      const { visits: v, requests, payments } = await api<{ visits: number; requests: number; payments: number }>('/api/account');
      const what = `${v} visit${v === 1 ? '' : 's'} with their prescriptions, ${requests} booking request${requests === 1 ? '' : 's'}, ${payments} payment record${payments === 1 ? '' : 's'}, and your sign-in`;
      if (!confirm(`Delete your account and all your data? This removes ${what}. It cannot be undone.`)) return;
      await api('/api/account', { method: 'DELETE' });
      logout();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setDeleting(false);
    }
  };

  const upcoming = (visits ?? []).filter((v) => !ENDED[v.status]).sort((a, b) => +new Date(a.scheduledAt) - +new Date(b.scheduledAt));
  const past = (visits ?? []).filter((v) => ENDED[v.status]);

  return (
    <section id="visits" className="bg-raised">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-[36px] font-medium leading-[44px] tracking-[-0.01em]">My visits</h2>
        {error ? <p className="mt-4 text-bad">{error}</p> : null}
        {!visits ? (
          error ? null : <Loader text="Getting your visits ready…" />
        ) : !visits.length ? (
          <p className="mt-4 text-soft">Your visits and prescriptions will appear here after you book.</p>
        ) : (
          <div className="mt-8 space-y-10">
            {upcoming.length ? (
              <ul className="space-y-3">
                {upcoming.map((v) => (
                  <li key={v.id} className="panel flex flex-wrap items-center gap-x-6 gap-y-4 p-5">
                    {v.tokenNumber ? <Token n={v.tokenNumber} size="lg" /> : null}
                    <div className="min-w-0 flex-1 break-words">
                      <p className="text-lg font-medium leading-7">
                        {formatDate(v.scheduledAt, { weekday: 'long', day: 'numeric', month: 'long' })}, {formatTime(v.scheduledAt)}
                      </p>
                      <p className="text-soft">
                        {v.bookedForName}, {v.appointmentType === 'ONLINE' ? 'video call' : 'at the clinic'}
                        {v.status === 'SCHEDULED' && v.appointmentType === 'OFFLINE' ? `, booking code ${v.bookingCode}` : ''}
                      </p>
                      {v.appointmentType === 'OFFLINE' && doctor.consultationFee > 0 ? (
                        <p className="mt-1 text-soft">{v.paidAt ? `${rupees(v.feeAmount ?? 0)} paid` : `Pay ${rupees(doctor.consultationFee)} at the clinic`}</p>
                      ) : null}
                      {v.status === 'CHECKED_IN' ? (
                        <p className="mt-1 font-medium text-accent">
                          {v.patientsAhead === 0 ? 'You are next' : `${v.patientsAhead} ahead of you`}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {v.appointmentType === 'ONLINE' && v.meetLink ? (
                        <a className="btn btn-primary" href={v.meetLink} target="_blank" rel="noopener noreferrer">
                          Join video call
                        </a>
                      ) : v.appointmentType === 'OFFLINE' ? (
                        <a className="btn btn-secondary" href={mapsUrl(doctor.clinicAddress)} target="_blank" rel="noopener noreferrer">
                          Directions
                        </a>
                      ) : null}
                      {v.status === 'SCHEDULED' ? (
                        <button type="button" className="btn btn-secondary" onClick={() => setChanging(changing === v.id ? null : v.id)}>
                          {changing === v.id ? 'Close' : 'Change'}
                        </button>
                      ) : null}
                      {v.status === 'SCHEDULED' ? (
                        <button type="button" className="btn btn-quiet" onClick={() => cancel(v)}>
                          Cancel
                        </button>
                      ) : null}
                    </div>
                    {changing === v.id ? (
                      <ChangeVisit
                        visit={v}
                        doctor={doctor}
                        onKeep={() => setChanging(null)}
                        onDone={() => {
                          setChanging(null);
                          onChanged();
                        }}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {past.length ? (
              <div>
                <h3 className="mb-2 text-lg font-medium">Past visits</h3>
                <ul className="divide-y divide-line border-y border-line">
                  {past.map((v) => (
                    <li key={v.id} className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-2 py-3">
                      <span className="w-28 tabular-nums">{formatDate(v.scheduledAt)}</span>
                      <span className="min-w-0 flex-1 break-words text-soft">
                        {v.bookedForName}
                        {v.chiefComplaint ? `, ${v.chiefComplaint}` : ''}
                      </span>
                      <span className="text-sm text-muted">{[ENDED[v.status], refundText(v)].filter(Boolean).join(', ')}</span>
                      {v.prescription ? (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() =>
                            openPdf({ title: `Prescription ${rxNumber(v.prescription!.number)}`, url: `/api/prescriptions/${v.prescription!.id}/pdf` })
                          }
                        >
                          Prescription
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
        <div className="mt-20 border-t border-line pt-8">
          <h3 className="text-lg font-medium">Your data</h3>
          <p className="mt-2 max-w-2xl text-soft">
            You can delete your account and everything CareSync holds about you. You need to cancel any upcoming visits first.
          </p>
          <button type="button" className="btn btn-quiet mt-4 text-bad" onClick={deleteData} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete my account and data'}
          </button>
        </div>
      </div>
    </section>
  );
}
