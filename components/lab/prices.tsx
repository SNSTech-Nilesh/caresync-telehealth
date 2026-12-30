'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import type { LabTestRow } from '@/lib/lab/types';
import { rupees } from '@/lib/lab/format';

/** The lab's own price list. Price changes apply to tests sent from now on; tests already sent keep their price. */
export default function LabPrices() {
  const [tests, setTests] = useState<LabTestRow[] | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [hours, setHours] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(
    () =>
      api<{ tests: LabTestRow[] }>('/api/lab/tests')
        .then((r) => setTests(r.tests))
        .catch((err) => setNote({ text: errorText(err), bad: true })),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
      setNote({ text: done });
      await load();
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    void act(async () => {
      await api('/api/lab/tests', { body: { testName: name, price, turnaroundHours: hours } });
      setName('');
      setPrice('');
      setHours('');
    }, 'Test added');
  };

  return (
    <div className="max-w-4xl">
      <h1 className="text-[34px] font-medium leading-10">Price list</h1>
      <p className="mt-2 text-soft">What you charge for each test, and how many hours it takes. Changes apply to tests sent from now on.</p>

      <form onSubmit={add} className="panel mt-6 grid gap-4 p-5 sm:grid-cols-[1fr_140px_140px_auto] sm:items-end">
        <label>
          <span className="label">Test</span>
          <input className="field" required maxLength={120} disabled={busy} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span className="label">Price, ₹</span>
          <input className="field tabular-nums" inputMode="decimal" disabled={busy} value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label>
          <span className="label">Hours to report</span>
          <input className="field tabular-nums" inputMode="numeric" disabled={busy} value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ''))} />
        </label>
        <button className="btn btn-primary h-10" disabled={busy}>
          Add test
        </button>
      </form>

      <p role="status" className={`mt-4 text-sm empty:hidden ${note?.bad ? 'text-bad' : 'text-accent'}`}>{note?.text}</p>

      {!tests ? (
        <Loader text="Getting the price list…" />
      ) : !tests.length ? (
        <p className="mt-6 text-soft">No tests yet. Add the tests your lab does.</p>
      ) : (
        <ul className="panel mt-4 divide-y divide-line">
          {tests.map((t) => (
            <li key={t.id} className="grid gap-3 px-5 py-3 sm:grid-cols-[1fr_140px_140px_auto] sm:items-center">
              <span className="font-medium">{t.testName}</span>
              <label>
                <span className="sr-only">Price of {t.testName}, rupees</span>
                <input
                  key={`p-${t.id}-${t.price}`}
                  className="field h-9 tabular-nums"
                  inputMode="decimal"
                  defaultValue={t.price == null ? '' : String(t.price / 100)}
                  disabled={busy}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v !== (t.price == null ? '' : String(t.price / 100))) void act(() => api(`/api/lab/tests/${t.id}`, { method: 'PATCH', body: { price: v } }), `${t.testName}: price saved`);
                  }}
                />
              </label>
              <label>
                <span className="sr-only">Hours to report for {t.testName}</span>
                <input
                  key={`h-${t.id}-${t.turnaroundHours}`}
                  className="field h-9 tabular-nums"
                  inputMode="numeric"
                  defaultValue={t.turnaroundHours ?? ''}
                  disabled={busy}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v !== String(t.turnaroundHours ?? '')) void act(() => api(`/api/lab/tests/${t.id}`, { method: 'PATCH', body: { turnaroundHours: v } }), `${t.testName}: time saved`);
                  }}
                />
              </label>
              <button type="button" className="btn btn-quiet h-9 justify-self-start px-2 sm:justify-self-end" disabled={busy} onClick={() => {
                if (confirm(`Take ${t.testName} off your list? Past orders are kept.`)) void act(() => api(`/api/lab/tests/${t.id}`, { method: 'DELETE' }), `${t.testName} removed`);
              }}>
                Remove
              </button>
              <span className="sr-only">{rupees(t.price)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
