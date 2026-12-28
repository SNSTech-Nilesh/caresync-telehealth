'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import DayBar from '@/components/chemist/day-bar';
import { Note, openBill } from '@/components/chemist/bits';
import Give from '@/components/chemist/give';
import { mobile } from '@/components/staff/visit-bits';
import { api, errorText } from '@/lib/api';
import { usePoll } from '@/lib/hooks/use-poll';
import { clinicDate, formatDate, formatTime } from '@/lib/clinic-time';
import { rxNumber } from '@/lib/prescription/frequency';
import type { Bill, RxDetail, RxRow, RxState } from '@/lib/chemist/types';

const STATE: Record<RxState, [string, string]> = {
  WAITING: ['Waiting', 'bg-accent-wash text-accent'],
  PARTLY: ['Partly given', 'bg-warn-wash text-warn'],
  DONE: ['Done', 'bg-raised text-muted'],
};

export default function Counter() {
  const [date, setDate] = useState(clinicDate);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [loaded, setLoaded] = useState<{ view: string; rows: RxRow[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // One day's list is never shown under another day's heading.
  const view = query ? 'search' : date;
  const rows = loaded?.view === view ? loaded.rows : null;
  const [listReads, setListReads] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [rx, setRx] = useState<RxDetail | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [reads, setReads] = useState(0); // a fresh form after a failed sale
  const [bill, setBill] = useState<Bill | null>(null);
  const listTurn = useRef(0);
  const rxTurn = useRef(0);
  const rxOpen = useRef<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);

  const loadList = useCallback(async () => {
    const turn = ++listTurn.current;
    try {
      const r = await api<{ prescriptions: RxRow[] }>(`/api/chemist/prescriptions?${query ? `q=${encodeURIComponent(query)}` : `date=${date}`}`);
      if (listTurn.current !== turn) return;
      setLoaded({ view, rows: r.prescriptions });
      setFailed(null);
    } catch (err) {
      if (listTurn.current === turn) setFailed(errorText(err));
    }
  }, [date, query, view]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void loadList();
  }, [loadList, listReads]);
  usePoll(loadList, 15_000);

  const loadRx = useCallback(async (id: string) => {
    const turn = ++rxTurn.current;
    try {
      const r = await api<{ prescription: RxDetail }>(`/api/chemist/prescriptions/${id}`);
      if (rxTurn.current === turn) setRx(r.prescription);
    } catch (err) {
      if (rxTurn.current === turn) setNote({ text: errorText(err), bad: true });
    }
  }, []);
  // Reads again when the doctor sends a changed version of the open prescription.
  const openRevision = rows?.find((r) => r.id === openId)?.revision;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    if (openId) void loadRx(openId);
  }, [openId, openRevision, loadRx]);

  const open = (id: string | null) => {
    rxTurn.current++;
    rxOpen.current = id;
    setOpenId(id);
    setRx(null);
    setNote(null);
    setBill(null);
  };
  const refresh = () => {
    if (rxOpen.current) void loadRx(rxOpen.current); // they may have opened another one meanwhile
    setListReads((n) => n + 1);
  };

  const order: RxState[] = ['WAITING', 'PARTLY', 'DONE'];
  // First come, first served while waiting; search results stay newest first.
  const shown = query ? rows : rows && [...rows].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || +new Date(a.issuedAt) - +new Date(b.issuedAt));
  const waiting = rows?.filter((r) => r.state === 'WAITING').length ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <DayBar date={date} onChange={(d) => { setDate(d); setSearch(''); setQuery(''); open(null); }} title={query ? 'Search results' : undefined} />
        <label className="relative w-full sm:w-80">
          <span className="sr-only">Search by name, mobile or prescription number</span>
          <Search size={18} strokeWidth={1.5} className="absolute left-3 top-2.5 text-muted" />
          <input className="field h-9 pl-9" type="search" placeholder="Name, mobile or RX number" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <section className={`panel overflow-hidden ${openId ? 'max-lg:hidden' : ''}`} aria-label="Prescriptions">
          {query ? null : <p className="border-b border-line px-4 py-3 text-sm text-soft">{waiting} waiting</p>}
          {failed ? <p className="border-b border-line bg-bad-wash px-4 py-3 text-sm text-bad">{failed}</p> : null}
          {!shown ? (
            failed ? null : <Loader text="Getting prescriptions ready…" />
          ) : !shown.length ? (
            <p className="px-4 py-6 text-soft">
              {query ? 'No prescriptions match that search.' : 'No prescriptions on this day. They appear here as soon as the doctor sends them.'}
            </p>
          ) : (
            <ul className="divide-y divide-line lg:max-h-[calc(100dvh-220px)] lg:overflow-y-auto">
              {shown.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-current={openId === r.id ? 'true' : undefined}
                    className={`block w-full cursor-pointer px-4 py-3 text-left transition-colors duration-150 ${openId === r.id ? 'bg-accent-wash' : 'hover:bg-raised'}`}
                    onClick={() => (openId === r.id && rx ? undefined : open(r.id))}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={`truncate font-medium ${r.state === 'DONE' ? 'text-soft' : ''}`}>{r.patientName}</span>
                      <span className={`shrink-0 rounded-[5px] px-1.5 text-[13px] leading-5 ${STATE[r.state][1]}`}>{STATE[r.state][0]}</span>
                    </span>
                    <span className="mt-0.5 flex justify-between gap-3 text-sm tabular-nums text-soft">
                      <span>
                        {rxNumber(r.number)}, {r.medicines} {r.medicines === 1 ? 'medicine' : 'medicines'}
                      </span>
                      <span>{query ? formatDate(r.issuedAt, { day: 'numeric', month: 'short' }) : formatTime(r.issuedAt)}</span>
                    </span>
                    {query ? <span className="text-sm tabular-nums text-soft">{mobile(r.phoneNumber)}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className={openId ? '' : 'max-lg:hidden'}>
          {openId ? (
            <button type="button" className="btn btn-quiet mb-3 -ml-2 gap-2 lg:hidden" onClick={() => open(null)}>
              <ArrowLeft size={18} strokeWidth={1.5} /> All prescriptions
            </button>
          ) : null}
          {bill ? (
            <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-control bg-accent-wash px-4 py-3 text-accent">
              <span>
                Bill {bill.number} is made and the stock is updated
              </span>
              <button type="button" className="btn btn-primary" onClick={() => openBill(bill)}>
                Print bill
              </button>
            </div>
          ) : null}
          <Note note={note} />
          {rx && rx.id === openId ? (
            <Give
              key={`${rx.id}-${rx.revision}-${rx.seen}-${reads}`}
              rx={rx}
              onSold={(b) => {
                if (rxOpen.current === rx.id) {
                  setNote(null);
                  setBill(b);
                }
                refresh();
              }}
              onFailed={async (text) => {
                setListReads((n) => n + 1);
                if (rxOpen.current !== rx.id) return setNote({ text: `${rx.patientName}: ${text}`, bad: true });
                setBill(null);
                setNote({ text, bad: true });
                await loadRx(rx.id);
                setReads((n) => n + 1);
              }}
              onChanged={refresh}
            />
          ) : openId ? (
            note?.bad ? null : <Loader text="Getting prescriptions ready…" />
          ) : (
            <p className="panel p-6 text-soft">Choose a prescription from the list to give its medicines.</p>
          )}
        </div>
      </div>
    </>
  );
}
