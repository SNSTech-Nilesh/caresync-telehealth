'use client';

import Loader from '@/components/loader';

import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { clinicDate, formatDate } from '@/lib/clinic-time';
import { rupees } from '@/lib/lab/format';
import { STAGE_LABEL, type LabOrderRow } from '@/lib/lab/types';
import { rxNumber } from '@/lib/prescription/frequency';

/** Money for the tests sent in a date range: totals, by test and by day, and a CSV for the accountant. */
export default function LabBilling() {
  const today = clinicDate();
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  // Results are kept with the range they belong to, so a new range never shows the old one's totals.
  const key = `${from}|${to}`;
  const [result, setResult] = useState<{ key: string; orders?: LabOrderRow[]; error?: string } | null>(null);
  const orders = result?.key === key ? result.orders ?? null : null;
  const failed = from > to ? 'The start date is after the end date.' : result?.key === key ? result.error ?? null : null;

  useEffect(() => {
    if (from > to) return;
    let live = true;
    api<{ orders: LabOrderRow[] }>(`/api/lab/orders?from=${from}&to=${to}`)
      .then((r) => live && setResult({ key, orders: r.orders }))
      .catch((err) => live && setResult({ key, error: errorText(err) }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key is derived from from and to
  }, [from, to]);

  const summary = useMemo(() => {
    const list = orders ?? [];
    const byTest = new Map<string, { count: number; amount: number }>();
    const byDay = new Map<string, { count: number; amount: number }>();
    for (const o of list) {
      const t = byTest.get(o.testName) ?? { count: 0, amount: 0 };
      t.count += 1;
      t.amount += o.price ?? 0;
      byTest.set(o.testName, t);
      const d = clinicDate(o.sentAt);
      const day = byDay.get(d) ?? { count: 0, amount: 0 };
      day.count += 1;
      day.amount += o.price ?? 0;
      byDay.set(d, day);
    }
    return {
      count: list.length,
      amount: list.reduce((s, o) => s + (o.price ?? 0), 0),
      byTest: [...byTest.entries()].sort((a, b) => b[1].amount - a[1].amount),
      byDay: [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)),
    };
  }, [orders]);

  const csv = () => {
    const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Date sent', 'Prescription', 'Patient', 'Test', 'Doctor', 'Stage', 'Price (₹)', 'Reported on'],
      ...(orders ?? []).map((o) => [
        clinicDate(o.sentAt),
        rxNumber(o.prescription.number),
        o.prescription.appointment.bookedForName || o.prescription.patient.name,
        o.testName,
        o.prescription.doctor.fullName,
        STAGE_LABEL[o.status],
        o.price == null ? '' : (o.price / 100).toFixed(2),
        o.reportedAt ? clinicDate(o.reportedAt) : '',
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lab-billing-${from}-to-${to}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <div className="max-w-4xl">
      <h1 className="text-[34px] font-medium leading-10">Billing</h1>
      <div className="mt-6 flex flex-wrap items-end gap-4">
        <label>
          <span className="label">From</span>
          <input className="field" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          <span className="label">To</span>
          <input className="field" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button type="button" className="btn btn-secondary h-10 gap-2 px-4" onClick={csv} disabled={!orders?.length}>
          <Download size={16} strokeWidth={1.5} /> Download CSV
        </button>
      </div>

      {failed ? <p className="mt-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">{failed}</p> : null}
      {!orders && !failed ? <Loader text="Adding up the tests…" /> : null}

      {orders ? (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-3">
            <div className="panel p-4">
              <dt className="text-sm text-soft">Tests sent</dt>
              <dd className="mt-1 text-2xl font-medium tabular-nums">{summary.count}</dd>
            </div>
            <div className="panel p-4">
              <dt className="text-sm text-soft">Total billed</dt>
              <dd className="mt-1 text-2xl font-medium tabular-nums">{rupees(summary.amount)}</dd>
            </div>
          </dl>

          <h2 className="mb-2 mt-8 text-xl font-medium">By test</h2>
          {summary.byTest.length ? (
            <table className="panel w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-4 py-2 font-normal">Test</th>
                  <th className="px-4 py-2 text-right font-normal">Count</th>
                  <th className="px-4 py-2 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {summary.byTest.map(([name, t]) => (
                  <tr key={name}>
                    <td className="px-4 py-2">{name}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{t.count}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{rupees(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-soft">No tests in this range.</p>
          )}

          <h2 className="mb-2 mt-8 text-xl font-medium">By day</h2>
          {summary.byDay.length ? (
            <table className="panel w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-4 py-2 font-normal">Day</th>
                  <th className="px-4 py-2 text-right font-normal">Count</th>
                  <th className="px-4 py-2 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {summary.byDay.map(([day, t]) => (
                  <tr key={day}>
                    <td className="px-4 py-2">{formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{t.count}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{rupees(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
