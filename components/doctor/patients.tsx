'use client';

import Loader from '@/components/loader';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { mobile } from '@/components/staff/visit-bits';
import { formatDate } from '@/lib/clinic-time';

interface Row {
  id: string;
  name: string;
  phoneNumber: string;
  visits: number;
  lastVisit: string | null;
  family: string[];
}

export default function Patients() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const id = setTimeout(() => {
      api<{ patients: Row[] }>(`/api/patients?q=${encodeURIComponent(q.trim())}`)
        .then((r) => {
          if (!active) return;
          setRows(r.patients);
          setError(null);
        })
        .catch((err) => {
          if (!active) return;
          setRows(null); // the earlier list does not belong to this search
          setError(errorText(err));
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [q]);

  return (
    <>
      <h1 className="text-[34px] font-medium leading-10">Patients</h1>
      <label className="relative mt-6 block max-w-lg">
        <span className="sr-only">Search by mobile number or name</span>
        <Search size={18} strokeWidth={1.5} className="absolute left-3 top-[15px] text-muted" />
        <input className="field h-12 pl-10 text-base" type="search" autoFocus placeholder="Mobile number or name" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {error ? <p className="mt-4 text-bad">{error}</p> : null}
      <div className="panel mt-6 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left">
          <thead className="border-b border-line text-[13px] text-muted">
            <tr>
              <th className="h-10 px-5 font-normal">Name</th>
              <th className="px-5 font-normal">Mobile</th>
              <th className="px-5 font-normal">Last visit</th>
              <th className="px-5 text-right font-normal">Visits</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(rows ?? []).map((p) => (
              <tr key={p.id} className="relative transition-colors duration-150 hover:bg-raised/60">
                <td className="px-5 py-3">
                  <Link href={`/doctor/patients/${p.id}`} className="font-medium after:absolute after:inset-0">
                    {p.name}
                  </Link>
                  {p.family.length ? <span className="block text-sm text-soft">Also {p.family.join(', ')}</span> : null}
                </td>
                <td className="px-5 py-3 tabular-nums">{mobile(p.phoneNumber)}</td>
                <td className="px-5 py-3 tabular-nums text-soft">{p.lastVisit ? formatDate(p.lastVisit) : 'Not seen yet'}</td>
                <td className="px-5 py-3 text-right tabular-nums">{p.visits}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows ? (
          error ? null : <Loader text="Finding patients…" />
        ) : !rows.length ? (
          <p className="px-5 py-8 text-soft">{q ? 'No patient matches that search.' : 'Patients appear here after their first booking.'}</p>
        ) : null}
      </div>
    </>
  );
}
