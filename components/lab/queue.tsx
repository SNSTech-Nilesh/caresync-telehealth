'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api, downloadFile, errorText } from '@/lib/api';
import { setStoredUser } from '@/lib/hooks/use-auth';
import { usePoll } from '@/lib/hooks/use-poll';
import { ageFrom, clinicDate } from '@/lib/clinic-time';
import { rxNumber } from '@/lib/prescription/frequency';
import { NEXT_STAGE, STAGE_LABEL, type LabOrderRow, type Stage } from '@/lib/lab/types';
import { rupees, when } from '@/lib/lab/format';

const TABS: { value: 'OPEN' | Stage | 'ALL'; label: string }[] = [
  { value: 'OPEN', label: 'Open' },
  { value: 'SENT', label: 'To collect' },
  { value: 'COLLECTED', label: 'Sample taken' },
  { value: 'PROCESSING', label: 'In the lab' },
  { value: 'REPORTED', label: 'Reported' },
  { value: 'ALL', label: 'All' },
];
const TYPES = 'application/pdf,image/jpeg,image/png';

/** The work board: what to collect, what is in the lab, what is overdue, and reports ready to hand back. */
export default function LabBoard() {
  const [lab, setLab] = useState<string | null>(null);
  const [today, setToday] = useState(clinicDate());
  const [orders, setOrders] = useState<LabOrderRow[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('OPEN');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(
    () =>
      api<{ lab: string; today: string; orders: LabOrderRow[] }>('/api/lab/orders')
        .then((r) => {
          setLab(r.lab);
          setToday(r.today);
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

  const run = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id);
    setNote(null);
    try {
      await fn();
      setNote({ text: done });
      await load();
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(null);
    }
  };

  const move = (o: LabOrderRow) => {
    const to = NEXT_STAGE[o.status];
    if (!to) return;
    void run(o.id, () => api(`/api/lab/orders/${o.id}`, { method: 'PATCH', body: { to } }), `${o.testName}: ${STAGE_LABEL[to].toLowerCase()}`);
  };

  const upload = async (o: LabOrderRow, file: File) => {
    const form = new FormData();
    form.append('file', file);
    await run(
      o.id,
      async () => {
        const res = await fetch(`/api/lab/orders/${o.id}/report`, { method: 'POST', body: form });
        if (res.status === 401) setStoredUser(null);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not upload the report. Try again.');
      },
      `Report for ${o.testName} sent to reception.`
    );
  };

  const saveNote = (o: LabOrderRow, labNote: string) => {
    if ((o.labNote ?? '') === labNote) return;
    void run(o.id, () => api(`/api/lab/orders/${o.id}`, { method: 'PATCH', body: { labNote } }), 'Note saved');
  };

  const counts = useMemo(() => {
    const open = (orders ?? []).filter((o) => o.status !== 'REPORTED');
    const overdue = open.filter((o) => o.dueAt && new Date(o.dueAt) < new Date());
    const reportedToday = (orders ?? []).filter((o) => o.reportedAt && clinicDate(o.reportedAt) === today);
    const revenueToday = (orders ?? []).filter((o) => clinicDate(o.sentAt) === today).reduce((sum, o) => sum + (o.price ?? 0), 0);
    return {
      toCollect: (orders ?? []).filter((o) => o.status === 'SENT').length,
      inLab: (orders ?? []).filter((o) => o.status === 'COLLECTED' || o.status === 'PROCESSING').length,
      overdue: overdue.length,
      reportedToday: reportedToday.length,
      revenueToday,
    };
  }, [orders, today]);

  const shown = (orders ?? []).filter((o) => {
    if (tab === 'OPEN' ? o.status === 'REPORTED' : tab !== 'ALL' && o.status !== tab) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const a = o.prescription.appointment;
    return [o.testName, a.bookedForName, o.prescription.patient.name].some((v) => v?.toLowerCase().includes(q));
  });

  return (
    <div>
      <h1 className="text-[34px] font-medium leading-10">{lab ?? 'Work board'}</h1>

      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ['To collect', counts.toCollect],
          ['In the lab', counts.inLab],
          ['Overdue', counts.overdue],
          ['Reported today', counts.reportedToday],
          ['Billed today', rupees(counts.revenueToday)],
        ].map(([label, value]) => (
          <div key={label as string} className="panel p-4">
            <dt className="text-sm text-soft">{label}</dt>
            <dd className={`mt-1 text-2xl font-medium tabular-nums ${label === 'Overdue' && counts.overdue ? 'text-bad' : ''}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Stage">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              className={`h-9 rounded-control px-3 text-sm ${tab === t.value ? 'bg-raised font-medium text-ink' : 'text-soft hover:bg-raised hover:text-ink'}`}
              onClick={() => setTab(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="relative ml-auto w-full sm:w-72">
          <span className="sr-only">Search by patient or test</span>
          <Search size={18} strokeWidth={1.5} className="absolute left-3 top-2.5 text-muted" />
          <input className="field h-9 pl-9" type="search" placeholder="Patient or test" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      <p role="status" aria-live="polite" className={`mt-4 rounded-control px-3 py-2 text-sm empty:hidden ${note?.bad ? 'bg-bad-wash text-bad' : 'bg-accent-wash text-accent'}`}>
        {note?.text}
      </p>
      {failed ? <p className="mt-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">{failed}</p> : null}

      {!orders ? (
        failed ? null : <Loader text="Getting the tests ready…" />
      ) : shown.length ? (
        <ul className="panel mt-4 divide-y divide-line">
          {shown.map((o) => {
            const a = o.prescription.appointment;
            const who = a.bookedForName || o.prescription.patient.name;
            const ageSex = [ageFrom(a.dateOfBirth, a.scheduledAt), a.gender].filter(Boolean).join(', ');
            const late = o.status !== 'REPORTED' && o.dueAt && new Date(o.dueAt) < new Date();
            const next = NEXT_STAGE[o.status];
            return (
              <li key={o.id} className="grid gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{o.testName}</span>
                    <span className="rounded-control bg-raised px-2 py-0.5 text-xs text-soft">{STAGE_LABEL[o.status]}</span>
                    {late ? <span className="rounded-control bg-bad-wash px-2 py-0.5 text-xs text-bad">Overdue</span> : null}
                  </p>
                  <p className="text-sm text-soft">
                    {who}
                    {ageSex ? `, ${ageSex}` : ''} · {o.prescription.doctor.fullName} · {rxNumber(o.prescription.number)}
                  </p>
                  <p className="text-sm text-muted">
                    Sent {when(o.sentAt)}
                    {o.dueAt ? ` · due ${when(o.dueAt)}` : ''}
                    {o.price != null ? ` · ${rupees(o.price)}` : ''}
                  </p>
                  {o.indication || o.doctorPhone ? (
                    <p className="mt-2 rounded-control bg-raised px-3 py-2 text-sm">
                      <span className="text-soft">From the doctor:</span> {o.indication ?? 'No diagnosis given'}
                      {o.doctorPhone ? <span className="text-soft"> · call {o.doctorPhone}</span> : null}
                    </p>
                  ) : null}
                  {o.status !== 'REPORTED' ? (
                    <label className="mt-3 block max-w-md">
                      <span className="sr-only">Lab note for {o.testName}</span>
                      <input
                        key={`${o.id}-${o.labNote ?? ''}`}
                        className="field h-9"
                        maxLength={500}
                        placeholder="Note for this test"
                        defaultValue={o.labNote ?? ''}
                        disabled={busy === o.id}
                        onBlur={(e) => saveNote(o, e.target.value.trim())}
                      />
                    </label>
                  ) : o.labNote ? (
                    <p className="mt-2 text-sm text-soft">Note: {o.labNote}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-start gap-2 lg:justify-end">
                  {next ? (
                    <button type="button" className="btn btn-secondary h-10 px-4" disabled={busy === o.id} onClick={() => move(o)}>
                      {next === 'COLLECTED' ? 'Sample taken' : 'Start in the lab'}
                    </button>
                  ) : null}
                  <label className={`btn cursor-pointer h-10 px-4 ${o.status === 'REPORTED' ? 'btn-secondary' : 'btn-primary'} ${busy === o.id ? 'pointer-events-none opacity-60' : ''}`}>
                    {o.status === 'REPORTED' ? 'Upload a new report' : 'Upload report'}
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
                  {o.status === 'REPORTED' ? (
                    <button
                      type="button"
                      className="btn btn-secondary h-10 px-4"
                      disabled={busy === o.id}
                      onClick={() => {
                        setBusy(o.id);
                        downloadFile(`/api/lab/orders/${o.id}/report`, o.reportName ?? `${o.testName}.pdf`)
                          .catch((err) => setNote({ text: errorText(err), bad: true }))
                          .finally(() => setBusy(null));
                      }}
                    >
                      Download report
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-6 text-soft">Nothing here. New tests appear as reception and doctors send them.</p>
      )}
    </div>
  );
}
