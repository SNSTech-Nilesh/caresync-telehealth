'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import BookDialog from '@/components/staff/book-dialog';
import Dialog from '@/components/dialog';
import Token from '@/components/token';
import LabDialog from '@/components/reception/lab-dialog';
import CertificateDialog from '@/components/reception/certificate-dialog';
import { StatusTag, VitalsFields, VitalsLine, ageSex, mobile, visitName, vitalsOf } from '@/components/staff/visit-bits';
import { api, errorText, printPdf } from '@/lib/api';
import { useLatest } from '@/lib/hooks/use-latest';
import { usePoll } from '@/lib/hooks/use-poll';
import { addDays, clinicDate, formatDate, formatTime } from '@/lib/clinic-time';
import { rxNumber } from '@/lib/prescription/frequency';
import type { DoctorProfileView, Visit, Vitals } from '@/lib/types/booking';

type Open =
  | { kind: 'book'; freed?: { iso: string; type: 'OFFLINE' | 'ONLINE' } }
  | { kind: 'fee'; visit: Visit }
  | { kind: 'vitals'; visit: Visit }
  | { kind: 'lab'; visit: Visit }
  | { kind: 'certificate'; visit: Visit }
  | null;

/** Less-used actions for one visit, behind one button so the row stays readable. */
function RowMenu({ children }: { children: React.ReactNode }) {
  return (
    <details className="relative">
      <summary className="btn btn-secondary h-9 cursor-pointer list-none px-3 [&::-webkit-details-marker]:hidden">Actions</summary>
      <div
        className="absolute right-0 z-20 mt-1 flex min-w-56 flex-col gap-0.5 rounded-control border border-line bg-card p-1"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('button')) (e.currentTarget.parentElement as HTMLDetailsElement).open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}

const DESK_METHOD = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' } as const;
const METHOD = { ...DESK_METHOD, RAZORPAY: 'online' } as const;

export default function Desk() {
  const today = clinicDate();
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [loaded, setLoaded] = useState<{ view: string; visits: Visit[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [doctor, setDoctor] = useState<DoctorProfileView | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const latest = useLatest();
  // One day's list is never shown under another day's heading.
  const view = query ? 'search' : date;
  const visits = loaded?.view === view ? loaded.visits : null;

  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);

  const load = useCallback(async () => {
    const url = query ? `/api/appointments?q=${encodeURIComponent(query)}` : `/api/appointments?date=${date}`;
    const newest = latest();
    try {
      const { appointments } = await api<{ appointments: Visit[] }>(url);
      if (!newest()) return; // an older answer must not replace a newer one
      setLoaded({ view, visits: appointments });
      setFailed(null);
    } catch (err) {
      if (newest()) setFailed(errorText(err));
    }
  }, [date, query, view, latest]);
  // Reads what is on screen now, which may be another day than when a button was pressed.
  const [reads, setReads] = useState(0);
  const refresh = () => setReads((n) => n + 1);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void load();
  }, [load, reads]);
  usePoll(load, 15_000);

  const loadDoctor = useCallback(
    () =>
      api<{ profile: DoctorProfileView }>('/api/doctor/profile')
        .then((r) => setDoctor(r.profile))
        .catch(() => {}),
    []
  );
  useEffect(() => void loadDoctor(), [loadDoctor]);
  usePoll(loadDoctor, 60_000);

  const goTo = (day: string) => {
    setSearch('');
    setQuery('');
    setNote(null);
    setDate(day);
  };

  /** Runs one desk action, then refreshes the list. */
  const act = async (id: string, fn: () => Promise<string | void>) => {
    setBusy(id);
    setNote(null);
    try {
      const text = await fn();
      if (text) setNote({ text });
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy((b) => (b === id ? null : b));
      refresh();
    }
  };

  const checkIn = (v: Visit) =>
    act(v.id, async () => {
      const r = await api<{ appointment: { tokenNumber: number } }>('/api/appointments/check-in', { body: { appointmentId: v.id } });
      return `${visitName(v)} has token ${r.appointment.tokenNumber}`;
    });
  const setStatus = (v: Visit, status: 'NO_SHOW' | 'CANCELLED') =>
    act(v.id, async () => {
      const money = v.paymentMethod === 'RAZORPAY' ? ` The ₹${v.feeAmount?.toLocaleString('en-IN')} paid online goes back to them.` : '';
      if (status === 'CANCELLED' && !confirm(`Cancel ${visitName(v)}’s visit?${money}`)) return;
      await api(`/api/appointments/${v.id}`, { method: 'PATCH', body: { status } });
      // A walk-in had no time of their own to give away.
      const hadSlot = +new Date(v.scheduledAt) % 60_000 === 0;
      if (status === 'NO_SHOW' && hadSlot) setOpen({ kind: 'book', freed: { iso: v.scheduledAt, type: v.appointmentType } });
    });
  const print = (v: Visit, copy?: 'medicines') =>
    act(v.id, async () => {
      const id = v.prescription!.id;
      await printPdf(`/api/prescriptions/${id}/pdf${copy ? '?copy=medicines' : ''}`);
      await api(`/api/prescriptions/${id}/printed`, { body: { copy: copy ?? 'full' } });
    });
  const pause = (key: 'isOnlineEnabled' | 'isOfflineEnabled') =>
    act('pause', async () => {
      const r = await api<{ profile: DoctorProfileView }>('/api/doctor/profile', { method: 'PATCH', body: { [key]: !doctor![key] } });
      setDoctor(r.profile);
    });

  // Waiting patients in token order, then bookings by time, then finished visits.
  const rows = useMemo(() => {
    if (!visits || query) return visits;
    const rank = (v: Visit) => (v.status === 'CHECKED_IN' ? 0 : v.status === 'SCHEDULED' ? 1 : v.status === 'COMPLETED' ? 2 : 3);
    return [...visits].sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (rank(a) === 0 ? (a.tokenNumber ?? 0) - (b.tokenNumber ?? 0) : +new Date(a.scheduledAt) - +new Date(b.scheduledAt))
    );
  }, [visits, query]);
  const shown = (rows ?? []).filter(
    (v) => (statusFilter === 'ALL' || v.status === statusFilter) && (typeFilter === 'ALL' || v.appointmentType === typeFilter)
  );
  const toPrint = (visits ?? []).filter((v) => v.prescription && (!v.prescription.printedAt || !v.prescription.medicinesPrintedAt));

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button type="button" className="btn btn-secondary size-9 px-0" aria-label="Previous day" onClick={() => goTo(addDays(date, -1))}>
            <ChevronLeft size={18} strokeWidth={1.5} />
          </button>
          <button type="button" className="btn btn-secondary size-9 px-0" aria-label="Next day" onClick={() => goTo(addDays(date, 1))}>
            <ChevronRight size={18} strokeWidth={1.5} />
          </button>
        </div>
        <h1 className="mr-auto text-[34px] font-medium leading-10">
          {query ? 'Search results' : formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}
        </h1>
        {date !== today || query ? (
          <button type="button" className="btn btn-quiet" onClick={() => goTo(today)}>
            Back to today
          </button>
        ) : null}
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Search by name, mobile or booking code</span>
          <Search size={18} strokeWidth={1.5} className="absolute left-3 top-2.5 text-muted" />
          <input className="field h-9 pl-9" type="search" placeholder="Name, mobile or booking code" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <button type="button" className="btn btn-primary" onClick={() => setOpen({ kind: 'book' })}>
          Add a patient
        </button>
      </div>

      <div role="status" aria-live="polite">
        {failed ? <p className="mt-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">{failed}</p> : null}
        {note ? (
          <p className={`mt-4 rounded-control px-3 py-2 text-sm ${note.bad ? 'bg-bad-wash text-bad' : 'bg-accent-wash text-accent'}`}>{note.text}</p>
        ) : null}
      </div>

      {visits?.length ? (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <select className="field h-10 w-auto min-w-44" aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All statuses</option>
            <option value="CHECKED_IN">Waiting now</option>
            <option value="SCHEDULED">Booked</option>
            <option value="COMPLETED">Seen</option>
            <option value="NO_SHOW">Did not come</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <select className="field h-10 w-auto min-w-40" aria-label="Filter by visit type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="ALL">Clinic and video</option>
            <option value="OFFLINE">At the clinic</option>
            <option value="ONLINE">Video call</option>
          </select>
          <p className="text-sm text-soft">
            {shown.length} of {visits.length} visits
          </p>
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="panel relative overflow-x-auto">
          <table className="w-full min-w-[840px] text-left">
            <thead className="border-b border-line text-[13px] text-muted">
              <tr>
                {['Token', 'Time', 'Patient', 'Reason', 'Status', 'Fee', ''].map((h, i) => (
                  <th key={i} className="h-10 px-4 font-normal">
                    {h || <span className="sr-only">Actions</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((v) => {
                const isToday = clinicDate(v.scheduledAt) === today;
                const live = v.status === 'SCHEDULED' || v.status === 'CHECKED_IN';
                return (
                  <tr key={v.id} className={live ? '' : 'text-soft'}>
                    <td className="px-4 py-3">{v.tokenNumber ? <Token n={v.tokenNumber} /> : <span className="text-muted">–</span>}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      {query ? <span className="block text-sm text-soft">{formatDate(v.scheduledAt)}</span> : null}
                      {formatTime(v.scheduledAt)}
                      <span className="block text-sm text-muted">{v.appointmentType === 'ONLINE' ? 'Video' : 'Clinic'}</span>
                    </td>
                    <td className="min-w-52 px-4 py-3">
                      <span className="font-medium text-ink">{visitName(v)}</span>
                      <span className="block text-sm tabular-nums text-soft">
                        {[ageSex(v), mobile(v.patient.phoneNumber)].filter(Boolean).join(' · ')}
                        {v.bookingCode ? <span className="mt-1 block text-lg font-semibold text-ink">Code {v.bookingCode}</span> : null}
                      </span>
                      <VitalsLine v={v} />
                    </td>
                    <td className="max-w-52 px-4 py-3 text-sm text-soft">{v.chiefComplaint}</td>
                    <td className="px-4 py-3">
                      <StatusTag status={v.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm">
                      {v.payments?.[0]?.status.startsWith('REFUND') ? (
                        <span className="text-muted">{v.payments[0].status === 'REFUNDED' ? 'Refunded' : 'Refund on its way'}</span>
                      ) : v.paymentMethod === 'RAZORPAY' ? (
                        <span className="tabular-nums">₹{v.feeAmount?.toLocaleString('en-IN')} online</span>
                      ) : v.paidAt ? (
                        <button type="button" className="cursor-pointer tabular-nums hover:underline" onClick={() => setOpen({ kind: 'fee', visit: v })}>
                          ₹{v.feeAmount?.toLocaleString('en-IN')} {v.paymentMethod ? METHOD[v.paymentMethod] : ''}
                        </button>
                      ) : live || v.status === 'COMPLETED' ? (
                        <button type="button" className="btn btn-secondary h-8 px-3" onClick={() => setOpen({ kind: 'fee', visit: v })}>
                          Collect
                        </button>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {v.status === 'SCHEDULED' && v.appointmentType === 'OFFLINE' && isToday ? (
                          <button type="button" className="btn btn-primary h-9 px-4" disabled={busy === v.id} onClick={() => checkIn(v)}>
                            Check in
                          </button>
                        ) : null}
                        {v.status === 'NO_SHOW' && isToday && +new Date(v.scheduledAt) % 60_000 === 0 ? (
                          <button
                            type="button"
                            className="btn btn-primary h-9 px-4"
                            onClick={() => setOpen({ kind: 'book', freed: { iso: v.scheduledAt, type: v.appointmentType } })}
                          >
                            Give this time to someone else
                          </button>
                        ) : null}
                        <RowMenu>
                          {v.status === 'NO_SHOW' && v.appointmentType === 'OFFLINE' && isToday ? (
                            <button type="button" className="btn btn-quiet h-9 justify-start" disabled={busy === v.id} onClick={() => checkIn(v)}>
                              Arrived late, check in
                            </button>
                          ) : null}
                          {live ? (
                            <button type="button" className="btn btn-quiet h-9 justify-start" onClick={() => setOpen({ kind: 'vitals', visit: v })}>
                              Record vitals
                            </button>
                          ) : null}
                          {live && isToday ? (
                            <button type="button" className="btn btn-quiet h-9 justify-start" disabled={busy === v.id} onClick={() => setStatus(v, 'NO_SHOW')}>
                              Patient did not come
                            </button>
                          ) : null}
                          {v.status === 'SCHEDULED' ? (
                            <button type="button" className="btn btn-quiet h-9 justify-start" disabled={busy === v.id} onClick={() => setStatus(v, 'CANCELLED')}>
                              Cancel visit
                            </button>
                          ) : null}
                          {v.prescription ? (
                            <>
                              <button type="button" className="btn btn-quiet h-9 justify-start" disabled={busy === v.id} onClick={() => print(v)}>
                                Print prescription
                              </button>
                              <button type="button" className="btn btn-quiet h-9 justify-start" disabled={busy === v.id} onClick={() => print(v, 'medicines')}>
                                Print medicines
                              </button>
                            </>
                          ) : null}
                          {v.prescription?.status === 'ISSUED' ? (
                            <button type="button" className="btn btn-quiet h-9 justify-start" onClick={() => setOpen({ kind: 'lab', visit: v })}>
                              Lab tests
                            </button>
                          ) : null}
                          {v.status === 'CHECKED_IN' || v.status === 'COMPLETED' ? (
                            <button type="button" className="btn btn-quiet h-9 justify-start" onClick={() => setOpen({ kind: 'certificate', visit: v })}>
                              Medical certificate
                            </button>
                          ) : null}
                        </RowMenu>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!visits ? (
            failed ? null : <Loader text={date === today ? "Getting today's visits ready…" : 'Getting the visits ready…'} />
          ) : !visits.length ? (
            <p className="px-4 py-8 text-soft">{query ? 'No visits match that search.' : visits.length ? 'No visits match these filters.' : 'No visits on this day yet.'}</p>
          ) : null}
        </div>

        <aside className="space-y-6">
          <section className="panel p-5">
            <h2 className="text-xl font-medium">Ready to print</h2>
            {toPrint.length ? (
              <ul className="mt-3 divide-y divide-line">
                {toPrint.map((v) => (
                  <li key={v.id} className="py-3 last:pb-0">
                    <p className="flex justify-between gap-3">
                      <span className="font-medium">{visitName(v)}</span>
                      <span className="text-sm tabular-nums text-muted">{rxNumber(v.prescription!.number)}</span>
                    </p>
                    {v.prescription!.revision > 0 ? <p className="text-sm text-warn">Changed by the doctor, print again</p> : null}
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        className={`btn px-2 ${v.prescription!.printedAt ? 'btn-secondary' : 'btn-primary'}`}
                        disabled={busy === v.id}
                        onClick={() => print(v)}
                      >
                        {v.prescription!.printedAt ? 'Printed' : 'Prescription'}
                      </button>
                      <button
                        type="button"
                        className={`btn px-2 ${v.prescription!.medicinesPrintedAt ? 'btn-secondary' : 'btn-primary'}`}
                        disabled={busy === v.id}
                        onClick={() => print(v, 'medicines')}
                      >
                        {v.prescription!.medicinesPrintedAt ? 'Printed' : 'Chemist copy'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-soft">Prescriptions appear here as soon as the doctor sends them.</p>
            )}
          </section>

          {doctor ? (
            <section className="panel p-5">
              <h2 className="text-xl font-medium">New bookings</h2>
              {(
                [
                  ['isOfflineEnabled', 'Clinic visits'],
                  ['isOnlineEnabled', 'Video calls'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="mt-3 flex items-center justify-between">
                  <span>
                    {label} <span className="text-sm text-muted">{doctor[key] ? 'open' : 'paused'}</span>
                  </span>
                  <button type="button" className="btn btn-secondary h-8 px-3" disabled={busy === 'pause'} onClick={() => pause(key)}>
                    {doctor[key] ? 'Pause' : 'Open'}
                  </button>
                </div>
              ))}
            </section>
          ) : null}
        </aside>
      </div>

      {open?.kind === 'book' ? (
        <BookDialog
          freedSlot={open.freed}
          onClose={() => setOpen(null)}
          onBooked={(a) => {
            setOpen(null);
            setNote({
              text: a.tokenNumber
                ? `${a.bookedForName} has token ${a.tokenNumber}`
                : `${a.bookedForName} is booked for ${formatDate(a.scheduledAt)}, ${formatTime(a.scheduledAt)}. Booking code ${a.bookingCode}`,
            });
            refresh();
          }}
        />
      ) : null}
      {open?.kind === 'fee' ? (
        <FeeDialog
          visit={open.visit}
          fee={doctor?.consultationFee}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            refresh();
          }}
        />
      ) : null}
      {open?.kind === 'vitals' ? (
        <VitalsDialog
          visit={open.visit}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            refresh();
          }}
        />
      ) : null}
      {open?.kind === 'lab' ? <LabDialog visit={open.visit} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'certificate' ? <CertificateDialog visit={open.visit} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function FeeDialog({ visit, fee, onClose, onSaved }: { visit: Visit; fee?: number; onClose: () => void; onSaved: () => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const amount = typed ?? String(visit.feeAmount ?? fee ?? ''); // the fee may still be loading
  const gone = visit.status === 'CANCELLED' || visit.status === 'NO_SHOW';
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (payment: { amount: number; method: string } | null) => {
    setBusy(true);
    try {
      await api(`/api/appointments/${visit.id}`, { method: 'PATCH', body: { payment } });
      onSaved();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  return (
    <Dialog title={`Fee for ${visitName(visit)}`} askFirst={false} onClose={onClose}>
      <label>
        <span className="label">Amount in rupees</span>
        <input className="field text-lg tabular-nums" inputMode="numeric" disabled={gone} value={amount} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))} />
      </label>
      <p className="label mt-5">Paid by</p>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(DESK_METHOD).map(([method, label]) => (
          <button
            key={method}
            type="button"
            className={`btn h-11 ${visit.paymentMethod === method ? 'btn-primary' : 'btn-secondary'}`}
            disabled={busy || gone || amount === ''}
            onClick={() => save({ amount: Number(amount), method })}
          >
            {label}
          </button>
        ))}
      </div>
      {error ? <p className="mt-4 text-sm text-bad">{error}</p> : null}
      {visit.paidAt ? (
        <button type="button" className="btn btn-quiet mt-4" disabled={busy} onClick={() => save(null)}>
          Mark as not paid
        </button>
      ) : null}
    </Dialog>
  );
}

function VitalsDialog({ visit, onClose, onSaved }: { visit: Visit; onClose: () => void; onSaved: () => void }) {
  // Only what was changed here is saved, so the doctor's own readings are not put back to older ones.
  const [changed, setChanged] = useState<Partial<Record<keyof Vitals, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title={`Vitals for ${visitName(visit)}`} onClose={onClose} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api(`/api/appointments/${visit.id}`, { method: 'PATCH', body: changed });
            onSaved();
          } catch (err) {
            setError(errorText(err));
            setBusy(false);
          }
        }}
      >
        <VitalsFields value={{ ...vitalsOf(visit), ...changed }} onChange={(k, v) => setChanged({ ...changed, [k]: v })} />
        {error ? <p className="mt-4 text-sm text-bad">{error}</p> : null}
        <div className="mt-6 flex justify-end">
          <button className="btn btn-primary" disabled={busy}>
            Save vitals
          </button>
        </div>
      </form>
    </Dialog>
  );
}
