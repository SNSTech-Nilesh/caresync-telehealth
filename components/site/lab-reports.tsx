'use client';

import { useEffect, useState } from 'react';
import { api, downloadFile, errorText } from '@/lib/api';
import { formatDate } from '@/lib/clinic-time';

interface Report {
  id: string;
  testName: string;
  labName: string;
  reportedAt: string | null;
  reportName: string | null;
  prescriptionNo: string;
  doctorName: string;
  visitDate: string | null;
}

/** The lab reports for the patient's own tests, each one ready to download. Hidden until there is one. */
export default function LabReports({ version }: { version: number }) {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<{ reports: Report[] }>('/api/patient/lab-reports')
      .then((r) => setReports(r.reports))
      .catch((err) => setNote(errorText(err)));
  }, [version]);

  const download = async (r: Report) => {
    setBusy(r.id);
    setNote(null);
    try {
      await downloadFile(`/api/lab/orders/${r.id}/report`, r.reportName ?? `${r.testName}.pdf`);
    } catch (err) {
      setNote(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  if (!reports && !note) return null;
  if (!reports?.length && !note) return null;

  return (
    <section className="rise mt-16 max-w-3xl">
      <h2 className="text-2xl font-medium">Lab reports</h2>
      <p className="mt-1 text-sm text-soft">Reports from the laboratories for your tests. Download and keep them.</p>
      {note ? <p className="mt-3 text-sm text-bad">{note}</p> : null}
      <ul className="panel mt-5 divide-y divide-line">
        {reports?.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{r.testName}</p>
              <p className="text-sm text-soft">
                {r.labName} · {r.doctorName} · {r.prescriptionNo}
                {r.visitDate ? ` · ${formatDate(r.visitDate, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
              </p>
            </div>
            <button type="button" className="btn btn-secondary h-10 px-4" disabled={busy === r.id} onClick={() => download(r)}>
              {busy === r.id ? 'Downloading…' : 'Download report'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
