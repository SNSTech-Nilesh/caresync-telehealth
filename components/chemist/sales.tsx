'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useRef, useState } from 'react';
import DayBar from '@/components/chemist/day-bar';
import { METHOD, Note, openBill } from '@/components/chemist/bits';
import { api, errorText } from '@/lib/api';
import { clinicDate, formatDate, formatTime } from '@/lib/clinic-time';
import { money } from '@/lib/chemist/medicine';
import { rxNumber } from '@/lib/prescription/frequency';
import type { Bill, PayMethod } from '@/lib/chemist/types';

export default function Sales() {
  const [date, setDate] = useState(clinicDate);
  const [loaded, setLoaded] = useState<{ date: string; bills: Bill[] } | null>(null);
  const bills = loaded?.date === date ? loaded.bills : null;
  const [reads, setReads] = useState(0);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const r = await api<{ bills: Bill[] }>(`/api/chemist/sales?date=${date}`);
      if (latest.current === turn) setLoaded({ date, bills: r.bills });
    } catch (err) {
      if (latest.current === turn) setNote({ text: errorText(err), bad: true });
    }
  }, [date]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void load();
  }, [load, reads]);

  const cancel = async (b: Bill) => {
    if (!confirm(`Cancel bill ${b.number} and put its medicines back in stock? Return ${money(b.total)} to the patient.`)) return;
    setBusy(true);
    try {
      await api(`/api/chemist/sales/${b.id}`, { method: 'DELETE' });
      setNote({ text: `Bill ${b.number} is cancelled and its medicines are back in stock` });
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    }
    setBusy(false);
    setReads((n) => n + 1); // the day on screen now, which may have changed
  };

  const live = (bills ?? []).filter((b) => !b.cancelledAt);
  const sum = (m?: PayMethod) => live.filter((b) => !m || b.paymentMethod === m).reduce((n, b) => n + b.total, 0);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <DayBar date={date} onChange={(d) => { setDate(d); setNote(null); }} />
      </div>
      <Note note={note} />
      <dl className="panel mt-6 flex flex-wrap gap-x-12 gap-y-4 p-5 tabular-nums">
        <div>
          <dt className="text-sm text-soft">Taken this day</dt>
          <dd className="text-[28px] font-semibold leading-9">{money(sum())}</dd>
        </div>
        {(Object.keys(METHOD) as PayMethod[]).map((m) => (
          <div key={m}>
            <dt className="text-sm text-soft">{METHOD[m]}</dt>
            <dd className="text-lg font-medium leading-9">{money(sum(m))}</dd>
          </div>
        ))}
      </dl>

      <div className="panel relative mt-6 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left">
          <thead className="border-b border-line text-[13px] text-muted">
            <tr>
              {['Bill', 'Patient', 'Medicines', 'Paid by', 'Amount', ''].map((h, i) => (
                <th key={i} className={`h-10 px-4 font-normal ${h === 'Amount' ? 'text-right' : ''}`}>
                  {h || <span className="sr-only">Actions</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(bills ?? []).map((b) => (
              <tr key={b.id} className={b.cancelledAt ? 'text-muted' : ''}>
                <td className="px-4 py-3 align-top tabular-nums">
                  {b.number}
                  <span className="block text-sm text-soft">{formatTime(b.createdAt)}</span>
                </td>
                <td className="px-4 py-3 align-top">
                  <span className="font-medium">{b.patientName}</span>
                  <span className="block text-sm tabular-nums text-soft">{rxNumber(b.prescriptionNumber)}</span>
                </td>
                <td className="max-w-72 px-4 py-3 align-top text-sm text-soft">{b.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}</td>
                <td className="px-4 py-3 align-top text-sm">{b.cancelledAt ? <span className="text-bad">Cancelled {formatDate(b.cancelledAt, { day: 'numeric', month: 'short' })}</span> : METHOD[b.paymentMethod]}</td>
                <td className={`px-4 py-3 text-right align-top font-medium tabular-nums ${b.cancelledAt ? 'line-through' : ''}`}>{money(b.total)}</td>
                <td className="px-4 py-3 align-top">
                  <div className="flex justify-end gap-1">
                    <button type="button" className="btn btn-secondary h-8 px-3" onClick={() => openBill(b)}>
                      View
                    </button>
                    {b.cancelledAt ? null : (
                      <button type="button" className="btn btn-quiet h-8" disabled={busy} onClick={() => cancel(b)}>
                        Cancel
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!bills ? (
          note?.bad ? <p className="px-4 py-8 text-soft">Could not load the bills.</p> : <Loader text="Getting bills ready…" />
        ) : !bills.length ? (
          <p className="px-4 py-8 text-soft">No bills on this day.</p>
        ) : null}
      </div>
    </>
  );
}
