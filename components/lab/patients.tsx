'use client';

import Loader from '@/components/loader';

import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { addDays, ageFrom, clinicDate, formatDate } from '@/lib/clinic-time';
import type { LabOrderRow } from '@/lib/lab/types';

interface Patient {
  id: string;
  name: string;
  ageSex: string;
  tests: number;
  reported: number;
  lastSent: string;
  testNames: string[];
}

/** Patients whose tests this lab has done in the last year, with their history. Phone numbers are not shown. */
export default function LabPatients() {
  const [orders, setOrders] = useState<LabOrderRow[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const to = clinicDate();
    const from = addDays(to, -365);
    api<{ orders: LabOrderRow[] }>(`/api/lab/orders?from=${from}&to=${to}`)
      .then((r) => setOrders(r.orders))
      .catch((err) => setFailed(errorText(err)));
  }, []);

  const patients = useMemo<Patient[]>(() => {
    const byId = new Map<string, Patient>();
    for (const o of orders ?? []) {
      const p = o.prescription.patient;
      const a = o.prescription.appointment;
      const cur =
        byId.get(p.id) ??
        ({ id: p.id, name: a.bookedForName || p.name, ageSex: '', tests: 0, reported: 0, lastSent: o.sentAt, testNames: [] } as Patient);
      cur.tests += 1;
      if (o.status === 'REPORTED') cur.reported += 1;
      if (o.sentAt > cur.lastSent) cur.lastSent = o.sentAt;
      cur.ageSex = [ageFrom(a.dateOfBirth, a.scheduledAt), a.gender].filter(Boolean).join(', ');
      if (!cur.testNames.includes(o.testName)) cur.testNames.push(o.testName);
      byId.set(p.id, cur);
    }
    return [...byId.values()].sort((x, y) => (x.lastSent < y.lastSent ? 1 : -1));
  }, [orders]);

  const shown = patients.filter((p) => !search.trim() || p.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="max-w-4xl">
      <h1 className="text-[34px] font-medium leading-10">Patients</h1>
      <p className="mt-2 text-soft">Everyone whose tests you have done in the last year, most recent first.</p>

      <label className="relative mt-6 block w-full sm:w-72">
        <span className="sr-only">Search patients by name</span>
        <Search size={18} strokeWidth={1.5} className="absolute left-3 top-2.5 text-muted" />
        <input className="field h-9 pl-9" type="search" placeholder="Name" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>

      {failed ? <p className="mt-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">{failed}</p> : null}
      {!orders && !failed ? <Loader text="Getting patients ready…" /> : null}

      {orders && !shown.length ? <p className="mt-6 text-soft">No patients yet.</p> : null}
      {shown.length ? (
        <ul className="panel mt-4 divide-y divide-line">
          {shown.map((p) => (
            <li key={p.id} className="px-5 py-4">
              <button type="button" className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-left" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
                <span className="min-w-0 flex-1 font-medium">{p.name}</span>
                <span className="text-sm text-soft">{p.ageSex || '–'}</span>
                <span className="text-sm tabular-nums text-soft">
                  {p.tests} {p.tests === 1 ? 'test' : 'tests'}, {p.reported} reported
                </span>
                <span className="text-sm text-muted">Last {formatDate(p.lastSent, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </button>
              {open === p.id ? (
                <p className="mt-3 text-sm text-soft">
                  {p.testNames.join(', ')}
                  <span className="block text-muted">Tests are listed with the report when reception hands it over.</span>
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
