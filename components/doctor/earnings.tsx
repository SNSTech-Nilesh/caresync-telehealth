'use client';

import Loader from '@/components/loader';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { clinicDate, formatDate } from '@/lib/clinic-time';

interface Data {
  month: string;
  running: boolean;
  total: number;
  previous: number;
  visits: number;
  unpaid: number;
  today: number;
  byDay: Record<string, number>;
  byMethod: Record<string, number>;
  byType: Record<string, number>;
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const shift = (month: string, by: number) => {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
};
const LABEL: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', RAZORPAY: 'Paid online', OFFLINE: 'Clinic visits', ONLINE: 'Video calls' };

export default function Earnings() {
  const now = clinicDate().slice(0, 7);
  const [month, setMonth] = useState(now);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<Data>(`/api/doctor/earnings?month=${month}`)
      .then((d) => {
        if (!active) return;
        setData(d);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setData(null); // another month's figures do not belong here
        setError(errorText(err));
      });
    return () => {
      active = false;
    };
  }, [month]);

  const lastMonth = formatDate(`${shift(month, -1)}-01`, { month: 'long' });
  const change = data?.previous ? Math.round(((data.total - data.previous) / data.previous) * 100) : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[34px] font-medium leading-10">Earnings</h1>
        <button type="button" className="btn btn-secondary size-9 px-0" aria-label="Previous month" onClick={() => setMonth(shift(month, -1))}>
          <ChevronLeft size={18} strokeWidth={1.5} />
        </button>
        <span className="w-36 text-center">{formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}</span>
        <button type="button" className="btn btn-secondary size-9 px-0" aria-label="Next month" disabled={month >= now} onClick={() => setMonth(shift(month, 1))}>
          <ChevronRight size={18} strokeWidth={1.5} />
        </button>
      </div>
      {error ? <p className="mt-4 text-bad">{error}</p> : null}
      {!data ? (
        <p className="mt-8 text-soft">{error ? null : <Loader text="Working out earnings…" />}</p>
      ) : (
        <div className={data.month === month ? '' : 'opacity-50'}>
          <section className="panel mt-6 p-6">
            <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
              <div>
                <p className="text-sm text-soft">Fees collected</p>
                <p className="mt-1 text-[40px] font-medium leading-none tabular-nums">{inr(data.total)}</p>
                <p className="mt-2 text-sm text-soft">
                  {change === null
                    ? `Nothing recorded in ${lastMonth}`
                    : `${change >= 0 ? '+' : '−'}${Math.abs(change)}% vs ${data.running ? `the same days in ${lastMonth}` : lastMonth}`}
                </p>
              </div>
              <dl className="flex gap-10 tabular-nums">
                {data.running ? <Figure label="Today" value={inr(data.today)} /> : null}
                <Figure label="Paid visits" value={String(data.visits)} />
                <Figure label="Seen, fee not recorded" value={String(data.unpaid)} />
              </dl>
            </div>
            <DailyBars month={data.month} byDay={data.byDay} />
          </section>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <Split title="By visit type" values={data.byType} total={data.total} />
            <Split title="By payment method" values={data.byMethod} total={data.total} />
          </div>
        </div>
      )}
    </>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-soft">{label}</dt>
      <dd className="mt-1 text-xl font-medium">{value}</dd>
    </div>
  );
}

function DailyBars({ month, byDay }: { month: string; byDay: Record<string, number> }) {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const max = Math.max(...Object.values(byDay), 0);
  // A round axis top with a round halfway line.
  const step = 10 ** Math.max(0, Math.floor(Math.log10(max || 1)));
  const top = [1, 2, 4, 5, 10].map((k) => k * step).find((v) => v >= max) || 1;
  const today = clinicDate();

  return (
    <figure className="mt-8">
      <figcaption className="sr-only">Fees collected each day</figcaption>
      <div className="relative ml-14 h-64">
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -left-14 -top-2.5 w-12 text-right text-xs tabular-nums text-muted">{max ? inr(top * f) : f === 0 ? '₹0' : ''}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-[3px]">
          {days.map((d) => {
            const v = byDay[d] ?? 0;
            return (
              <div key={d} className="group relative flex h-full flex-1 items-end">
                <div className={`w-full rounded-t-[3px] ${d === today ? 'bg-accent' : 'bg-accent/40 group-hover:bg-accent/70'}`} style={{ height: `${(v / top) * 100}%` }} />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-[6px] bg-ink px-2 py-1 text-xs tabular-nums text-white group-hover:block">
                  {formatDate(d, { day: 'numeric', month: 'short' })}: {inr(v)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="ml-14 mt-2 flex gap-[3px] text-xs tabular-nums text-muted" aria-hidden="true">
        {days.map((d, i) => (
          <span key={d} className="flex-1 text-center">
            {i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}
          </span>
        ))}
      </div>
    </figure>
  );
}

function Split({ title, values, total }: { title: string; values: Record<string, number>; total: number }) {
  const rows = Object.entries(values)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  return (
    <section className="panel p-6">
      <h2 className="text-xl font-medium">{title}</h2>
      {rows.length ? (
        <dl className="mt-3 divide-y divide-line">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5 tabular-nums">
              <dt className="text-soft">{LABEL[k] ?? 'Other'}</dt>
              <dd>
                {inr(v)} <span className="inline-block w-11 text-right text-sm text-muted">{Math.round((v / total) * 100)}%</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-soft">Fees appear here once reception records them.</p>
      )}
    </section>
  );
}
