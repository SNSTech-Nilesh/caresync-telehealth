'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { setStoredUser } from '@/lib/hooks/use-auth';
import { usePoll } from '@/lib/hooks/use-poll';
import { ageFrom, formatDate, formatTime } from '@/lib/clinic-time';
import { rxNumber } from '@/lib/prescription/frequency';

interface Order {
  id: string;
  testName: string;
  status: 'SENT' | 'REPORTED';
  sentAt: string;
  reportedAt: string | null;
  reportName: string | null;
  prescription: {
    number: number;
    issuedAt: string | null;
    doctor: { fullName: string };
    patient: { name: string };
    appointment: { bookedForName: string | null; dateOfBirth: string | null; gender: string | null; scheduledAt: string };
  };
}

const TYPES = 'application/pdf,image/jpeg,image/png';

/** This laboratory's tests: what to do, and the reports already sent back to reception. */
export default function LabQueue() {
  const [lab, setLab] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(
    () =>
      api<{ lab: string; orders: Order[] }>('/api/lab/orders')
        .then((r) => {
          setLab(r.lab);
          setOrders(r.orders);
          setFailed(null);
        })
        .catch((err) => setFailed(errorText(err))),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);
  usePoll(load, 15_000);

  const upload = async (order: Order, file: File) => {
    setBusy(order.id);
    setNote(null);
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await fetch(`/api/lab/orders/${order.id}/report`, { method: 'POST', body: form });
      if (res.status === 401) setStoredUser(null);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not upload the report. Try again.');
      setNote({ text: `Report for ${order.testName} sent to reception.` });
      await load();
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(null);
    }
  };

  const toDo = orders?.filter((o) => o.status === 'SENT') ?? [];
  const reported = orders?.filter((o) => o.status === 'REPORTED') ?? [];

  const row = (o: Order) => {
    const a = o.prescription.appointment;
    const who = a.bookedForName || o.prescription.patient.name;
    const ageSex = [ageFrom(a.dateOfBirth, a.scheduledAt), a.gender].filter(Boolean).join(', ');
    return (
      <li key={o.id} className="flex flex-wrap items-start gap-4 px-5 py-4">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{o.testName}</p>
          <p className="text-sm text-soft">
            {who}
            {ageSex ? `, ${ageSex}` : ''}
          </p>
          <p className="text-sm text-muted">
            {rxNumber(o.prescription.number)} · {o.prescription.doctor.fullName} · sent {formatDate(o.sentAt, { day: 'numeric', month: 'short' })}{' '}
            {formatTime(o.sentAt)}
          </p>
          {o.status === 'REPORTED' && o.reportedAt ? (
            <p className="mt-1 text-sm text-accent">
              Report sent to reception {formatDate(o.reportedAt, { day: 'numeric', month: 'short' })} {formatTime(o.reportedAt)}
              {o.reportName ? ` · ${o.reportName}` : ''}
            </p>
          ) : null}
        </div>
        <label className={`btn cursor-pointer ${o.status === 'SENT' ? 'btn-primary' : 'btn-secondary'} h-10 px-4 ${busy === o.id ? 'pointer-events-none opacity-60' : ''}`}>
          {o.status === 'SENT' ? 'Upload report' : 'Upload a new report'}
          <input
            type="file"
            accept={TYPES}
            className="sr-only"
            disabled={busy === o.id}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void upload(o, file);
            }}
          />
        </label>
      </li>
    );
  };

  return (
    <div className="max-w-4xl">
      <h1 className="text-[34px] font-medium leading-10">{lab ?? 'Test requests'}</h1>
      <p className="mt-2 text-soft">Upload each report as a PDF, JPG or PNG. Reception hands it to the patient.</p>

      <p role="status" aria-live="polite" className={`mt-4 rounded-control px-3 py-2 text-sm empty:hidden ${note?.bad ? 'bg-bad-wash text-bad' : 'bg-accent-wash text-accent'}`}>
        {note?.text}
      </p>
      {failed ? <p className="mt-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">{failed}</p> : null}

      {!orders ? (
        failed ? null : <Loader text="Getting the test requests ready…" />
      ) : (
        <>
          <h2 className="mb-2 mt-8 text-xl font-medium">To do ({toDo.length})</h2>
          {toDo.length ? (
            <ul className="panel divide-y divide-line">{toDo.map(row)}</ul>
          ) : (
            <p className="text-soft">No tests waiting. New ones appear here as reception sends them.</p>
          )}

          {reported.length ? (
            <>
              <h2 className="mb-2 mt-10 text-xl font-medium">Reports sent in the last two weeks</h2>
              <ul className="panel divide-y divide-line">{reported.map(row)}</ul>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
