'use client';

import { useCallback, useEffect, useState } from 'react';
import Dialog from '@/components/dialog';
import Loader from '@/components/loader';
import { visitName } from '@/components/staff/visit-bits';
import { api, downloadFile, errorText } from '@/lib/api';
import { formatDate } from '@/lib/clinic-time';
import { rxNumber } from '@/lib/prescription/frequency';
import type { Visit } from '@/lib/types/booking';

interface Lab {
  id: string;
  name: string;
  price: number | null;
  turnaroundHours: number | null;
}

export interface LabTestRow {
  testName: string;
  order: { id: string; status: 'SENT' | 'REPORTED'; labId: string; labName: string; sentAt: string; reportedAt: string | null; reportName: string | null } | null;
  options: Lab[];
}

/** Sends each test on a visit's prescription to a laboratory that does it, and hands over reports once they arrive. */
export default function LabDialog({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const rxId = visit.prescription!.id;
  const [tests, setTests] = useState<LabTestRow[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(
    () =>
      api<{ tests: LabTestRow[] }>(`/api/prescriptions/${rxId}/lab-orders`)
        .then((r) => {
          setTests(r.tests);
          setFailed(null);
        })
        .catch((err) => setFailed(errorText(err))),
    [rxId]
  );
  useEffect(() => {
    void load();
  }, [load]);

  const send = async (row: LabTestRow) => {
    const labId = picked[row.testName] ?? row.order?.labId ?? '';
    setBusy(row.testName);
    setNote(null);
    try {
      await api(`/api/prescriptions/${rxId}/lab-orders`, { body: { routes: [{ testName: row.testName, labId }] } });
      const lab = row.options.find((o) => o.id === labId)?.name ?? 'the laboratory';
      setNote({ text: `${row.testName} sent to ${lab}.` });
      await load();
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(null);
    }
  };

  const download = async (row: LabTestRow) => {
    if (!row.order) return;
    setBusy(row.testName);
    setNote(null);
    try {
      await downloadFile(`/api/lab/orders/${row.order.id}/report`, row.order.reportName ?? `${row.testName}.pdf`);
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog title={`Lab tests for ${visitName(visit)}`} askFirst={false} onClose={onClose} wide>
      <p className="text-sm text-soft">
        {rxNumber(visit.prescription!.number)}. Each test goes to a laboratory that does it. Reports come back here to hand over.
      </p>

      {note ? (
        <p role="status" className={`mt-4 rounded-control px-3 py-2 text-sm ${note.bad ? 'bg-bad-wash text-bad' : 'bg-accent-wash text-accent'}`}>
          {note.text}
        </p>
      ) : null}

      {!tests && !failed ? <Loader text="Getting the tests ready…" /> : null}
      {failed ? <p className="mt-4 text-sm text-bad">{failed}</p> : null}

      {tests && !tests.length ? <p className="mt-6 text-soft">The doctor has not asked for any tests on this prescription.</p> : null}

      {tests?.length ? (
        <ul className="mt-5 divide-y divide-line">
          {tests.map((row) => {
            const reported = row.order?.status === 'REPORTED';
            const current = picked[row.testName] ?? row.order?.labId ?? '';
            return (
              <li key={row.testName} className="py-4 first:pt-0">
                <p className="font-medium">{row.testName}</p>
                {row.order ? (
                  <p className="mt-1 text-sm text-soft">
                    {reported
                      ? `Report from ${row.order.labName}, received ${formatDate(row.order.reportedAt!, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
                      : `Sent to ${row.order.labName} on ${formatDate(row.order.sentAt, { day: 'numeric', month: 'short' })}, waiting for the report`}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-muted">Not sent yet</p>
                )}

                {reported ? (
                  <button type="button" className="btn btn-primary mt-3 h-9 px-4" disabled={busy === row.testName} onClick={() => download(row)}>
                    Download report
                  </button>
                ) : row.options.length ? (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="min-w-56 flex-1">
                      <span className="sr-only">Laboratory for {row.testName}</span>
                      <select className="field h-10" value={current} disabled={busy === row.testName} onChange={(e) => setPicked({ ...picked, [row.testName]: e.target.value })}>
                        <option value="">Choose a laboratory</option>
                        {row.options.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                            {o.price != null ? ` · ₹${(o.price / 100).toLocaleString('en-IN')}` : ''}
                            {o.turnaroundHours ? ` · ${o.turnaroundHours} h` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className="btn btn-primary h-10 px-4" disabled={!current || busy === row.testName} onClick={() => send(row)}>
                      {row.order ? 'Send to this lab' : 'Send'}
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-warn">No laboratory does this test yet. The doctor can add it under Staff, then Laboratories.</p>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </Dialog>
  );
}
