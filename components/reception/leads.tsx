'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useState } from 'react';
import Dialog from '@/components/dialog';
import Segmented from '@/components/segmented';
import SlotPicker from '@/components/slot-picker';
import { mobile } from '@/components/staff/visit-bits';
import { api, errorText } from '@/lib/api';
import { clinicDate, formatDate, formatTime } from '@/lib/clinic-time';
import { useLatest } from '@/lib/hooks/use-latest';
import { usePoll } from '@/lib/hooks/use-poll';
import type { ConfirmedBooking, Lead, RefundProblem, TimeSlot, VisitType } from '@/lib/types/booking';

const when = (d: string) => `${formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}, ${formatTime(d)}`;
const ago = (d: string) => (clinicDate(d) === clinicDate() ? `today, ${formatTime(d)}` : when(d));

const STATE: Record<Lead['state'], (l: Lead) => string> = {
  PAYING: (l) => `Paying now, time held until ${formatTime(l.heldUntil)}`,
  LINK_SENT: (l) => `Link sent, time held until ${formatTime(l.heldUntil)}`,
  TO_CALL: () => 'Did not pay',
  CALL_LATER: () => 'Call later',
  NOT_INTERESTED: () => 'Not interested',
};

/** People who asked for a time online and did not pay, for reception to call. */
export default function Leads() {
  const [data, setData] = useState<{ leads: Lead[]; refunds: RefundProblem[] } | null>(null);
  const [open, setOpen] = useState<{ kind: 'book' | 'call'; lead: Lead } | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const latest = useLatest();

  const load = useCallback(async () => {
    const newest = latest();
    try {
      const next = await api<{ leads: Lead[]; refunds: RefundProblem[] }>('/api/leads');
      if (!newest()) return;
      setData(next);
      setFailed(null);
    } catch (err) {
      if (newest()) setFailed(errorText(err));
    }
  }, [latest]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void load();
  }, [load]);
  usePoll(load, 15_000);

  const saved = (text: string) => {
    setOpen(null);
    setNote({ text });
    void load();
    window.dispatchEvent(new Event('caresync_leads_changed'));
  };
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setNote({ text: 'Payment link copied' });
    } catch {
      setNote({ text: `Copy this link: ${url}` });
    }
  };

  const active = (data?.leads ?? []).filter((l) => l.state !== 'NOT_INTERESTED');
  const closed = (data?.leads ?? []).filter((l) => l.state === 'NOT_INTERESTED');
  const shown = showClosed ? closed : active;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-[34px] font-medium leading-10">Leads</h1>
          <p className="text-soft">People who asked for a time online and have not paid</p>
        </div>
        <Segmented
          label="Which leads"
          value={showClosed ? 'closed' : 'open'}
          onChange={(v) => setShowClosed(v === 'closed')}
          options={[
            { value: 'open', label: 'To follow up' },
            { value: 'closed', label: 'Not interested' },
          ]}
        />
      </div>

      <div role="status" aria-live="polite">
        {failed ? <p className="mt-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">{failed}</p> : null}
        {note ? (
          <p className={`mt-4 break-words rounded-control px-3 py-2 text-sm ${note.bad ? 'bg-bad-wash text-bad' : 'bg-accent-wash text-accent'}`}>{note.text}</p>
        ) : null}
      </div>

      {data?.refunds.length ? (
        <section className="panel mt-6 p-5">
          <h2 className="text-xl font-medium">Refunds that did not go through</h2>
          <p className="text-sm text-soft">
            These are tried again by themselves. The usual cause is too little money in the clinic’s Razorpay balance.
          </p>
          <ul className="mt-2 divide-y divide-line">
            {data.refunds.map((r) => (
              <li key={r.id} className="py-3 text-sm">
                <p className="text-base">
                  <span className="font-medium">{r.patientName}</span>, <span className="tabular-nums">{mobile(r.phoneNumber)}, ₹{r.rupees.toLocaleString('en-IN')}</span>
                </p>
                <p className="text-soft">{r.reason}</p>
                <p className="text-bad">{r.error}</p>
                {r.paymentId ? <p className="text-muted">Razorpay payment {r.paymentId}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="panel relative mt-6 overflow-x-auto">
        <table className="w-full min-w-[960px] text-left">
          <thead className="border-b border-line text-[13px] text-muted">
            <tr>
              {['Patient', 'Time they chose', 'Reason', 'Status', ''].map((h, i) => (
                <th key={i} className="h-10 px-4 font-normal">
                  {h || <span className="sr-only">Actions</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((l) => {
              const text = `Your time on ${when(l.scheduledAt)} is held until ${formatTime(l.heldUntil)}. Pay ₹${l.rupees} here to confirm: ${l.linkUrl}`;
              return (
                <tr key={l.id}>
                  <td className="min-w-52 px-4 py-3">
                    <span className="font-medium">{l.patientName}</span>
                    <a className="block text-sm tabular-nums text-accent hover:underline" href={`tel:${l.phoneNumber}`}>
                      {mobile(l.phoneNumber)}
                    </a>
                    {l.accountName !== l.patientName ? <span className="block text-sm text-soft">Booked by {l.accountName}</span> : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                    <span className={l.past ? 'text-muted' : ''}>{when(l.scheduledAt)}</span>
                    <span className="block text-sm text-muted">
                      {l.appointmentType === 'ONLINE' ? 'Video' : 'Clinic'}, ₹{l.rupees.toLocaleString('en-IN')}
                    </span>
                  </td>
                  <td className="max-w-60 px-4 py-3 text-sm text-soft">{l.chiefComplaint}</td>
                  <td className="max-w-64 px-4 py-3 text-sm">
                    <span className={l.state === 'TO_CALL' ? 'font-medium text-warn' : ''}>{STATE[l.state](l)}</span>
                    <span className="block text-muted">
                      {l.calledAt ? `Called ${ago(l.calledAt)}` : `Asked ${ago(l.createdAt)}`}
                      {l.source === 'WHATSAPP' ? ' on WhatsApp' : ''}
                    </span>
                    {l.note ? <span className="block break-words text-soft">{l.note}</span> : null}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {l.state === 'PAYING' ? null : l.state === 'LINK_SENT' && l.linkUrl ? (
                        <>
                          <button type="button" className="btn btn-secondary h-8 px-3" onClick={() => copy(l.linkUrl!)}>
                            Copy link
                          </button>
                          <a
                            className="btn btn-quiet h-8"
                            href={`https://wa.me/${l.phoneNumber.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            WhatsApp
                          </a>
                        </>
                      ) : (
                        <button type="button" className="btn btn-primary h-8 px-3" onClick={() => setOpen({ kind: 'book', lead: l })}>
                          Book
                        </button>
                      )}
                      {l.state === 'PAYING' ? null : (
                        <button type="button" className="btn btn-quiet h-8" onClick={() => setOpen({ kind: 'call', lead: l })}>
                          Note the call
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!data ? (
          failed ? null : <Loader text="Getting leads ready…" />
        ) : !shown.length ? (
          <p className="px-4 py-8 text-soft">{showClosed ? 'Nobody here.' : 'Nobody to follow up. People appear here when they pick a time and do not pay.'}</p>
        ) : null}
      </div>

      {open?.kind === 'book' ? <BookLead lead={open.lead} onClose={() => setOpen(null)} onSaved={saved} /> : null}
      {open?.kind === 'call' ? <CallDialog lead={open.lead} onClose={() => setOpen(null)} onSaved={saved} /> : null}
    </>
  );
}

function BookLead({ lead, onClose, onSaved }: { lead: Lead; onClose: () => void; onSaved: (text: string) => void }) {
  const future = !lead.past;
  const [type, setType] = useState<VisitType>(lead.appointmentType);
  const [slot, setSlot] = useState<TimeSlot | null>(
    future ? { isoString: new Date(lead.scheduledAt).toISOString(), time: formatTime(lead.scheduledAt), available: true } : null
  );
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<string>) => {
    if (!slot) return setError('Choose a time.');
    setBusy(true);
    setError(null);
    try {
      onSaved(await fn());
    } catch (err) {
      setError(errorText(err));
      setVersion((v) => v + 1);
      setBusy(false);
    }
  };
  const link = () =>
    run(async () => {
      const r = await api<{ heldUntil: string }>(`/api/leads/${lead.id}/link`, { body: { scheduledAt: slot!.isoString, appointmentType: type } });
      return `Payment link sent to ${mobile(lead.phoneNumber)}. The time is held until ${formatTime(r.heldUntil)}`;
    });
  const desk = () =>
    run(async () => {
      const { appointment: a } = await api<{ appointment: ConfirmedBooking }>(`/api/leads/${lead.id}/book`, {
        body: { scheduledAt: slot!.isoString, appointmentType: type },
      });
      return `${a.bookedForName} is booked for ${when(a.scheduledAt)}. Booking code ${a.bookingCode}`;
    });

  return (
    <Dialog title={`Book ${lead.patientName}`} onClose={onClose} wide>
      <div className="space-y-5">
        <Segmented
          label="Visit type"
          value={type}
          onChange={(t) => {
            setType(t);
            setSlot(null);
            setError(null);
          }}
          options={[
            { value: 'OFFLINE', label: 'Clinic visit' },
            { value: 'ONLINE', label: 'Video call' },
          ]}
        />
        <SlotPicker type={type} value={slot} onChange={(s) => {
          setSlot(s);
          if (s) setError(null);
        }} version={version} initialDate={future ? clinicDate(lead.scheduledAt) : undefined} />
        {error ? (
          <p role="alert" className="rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
            {error}
          </p>
        ) : null}
        <p className="text-sm text-soft">
          The link goes by SMS and holds the time for up to an hour. The visit is booked when it is paid.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-secondary" disabled={busy || !slot} onClick={desk}>
            Book, pay at the desk
          </button>
          <button type="button" className="btn btn-primary" disabled={busy || !slot} onClick={link}>
            {slot ? `Send link for ${formatDate(slot.isoString, { day: 'numeric', month: 'short' })}, ${slot.time}` : 'Send payment link'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function CallDialog({ lead, onClose, onSaved }: { lead: Lead; onClose: () => void; onSaved: (text: string) => void }) {
  const [note, setNote] = useState(lead.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (outcome: 'CALL_LATER' | 'NOT_INTERESTED') => {
    setBusy(true);
    try {
      await api(`/api/leads/${lead.id}`, { method: 'PATCH', body: { outcome, note } });
      onSaved(outcome === 'CALL_LATER' ? `${lead.patientName} is marked to call later` : `${lead.patientName} moved to Not interested`);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  return (
    <Dialog title={`Call with ${lead.patientName}`} onClose={onClose}>
      <label>
        <span className="label">Note</span>
        <textarea className="field" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error ? <p className="mt-4 text-sm text-bad">{error}</p> : null}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-secondary h-11" disabled={busy} onClick={() => save('NOT_INTERESTED')}>
          Not interested
        </button>
        <button type="button" className="btn btn-primary h-11" disabled={busy} onClick={() => save('CALL_LATER')}>
          Call later
        </button>
      </div>
    </Dialog>
  );
}
