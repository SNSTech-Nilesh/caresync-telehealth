'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import Dialog from '@/components/dialog';
import Segmented from '@/components/segmented';
import { Note } from '@/components/chemist/bits';
import { api, errorText } from '@/lib/api';
import { useLatest } from '@/lib/hooks/use-latest';
import { addDays, clinicDate } from '@/lib/clinic-time';
import { countOf, expiryText, FORMS, inStock, money, usable, type Batch, type Form } from '@/lib/chemist/medicine';
import type { StockItem } from '@/lib/chemist/types';

type View = 'ALL' | 'LOW' | 'EXPIRING';

export default function Stock() {
  const today = clinicDate();
  const month = today.slice(0, 7);
  const soon = addDays(today, 90).slice(0, 7);
  const [stock, setStock] = useState<StockItem[] | null>(null);
  const [view, setView] = useState<View>('ALL');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState<StockItem | true | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  // What was typed in the batches dialog, by batch.
  const [counts, setCounts] = useState<Record<string, string>>({});
  const latest = useLatest();

  const load = useCallback(async () => {
    const newest = latest();
    try {
      const r = await api<{ stock: StockItem[] }>('/api/chemist/stock');
      if (newest()) setStock(r.stock);
    } catch (err) {
      if (newest()) setNote({ text: errorText(err), bad: true });
    }
  }, [latest]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void load();
  }, [load]);

  const low = (m: StockItem) => inStock(m.batches, month) <= m.lowAt;
  const expiring = (m: StockItem) => m.batches.some((b) => b.quantity > 0 && b.expiry <= soon);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = (stock ?? []).filter((m) => (view === 'LOW' ? low(m) : view === 'EXPIRING' ? expiring(m) : true) && words.every((w) => m.name.toLowerCase().includes(w)));
  const open = stock?.find((m) => m.id === openId);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[34px] font-medium leading-10">Stock</h1>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Search medicines</span>
          <Search size={18} strokeWidth={1.5} className="absolute left-3 top-2.5 text-muted" />
          <input className="field h-9 pl-9" type="search" placeholder="Search medicines" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          Add stock
        </button>
      </div>
      <Note note={note} />
      <div className="mt-6">
        <Segmented
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'LOW', label: `Low (${(stock ?? []).filter(low).length})` },
            { value: 'EXPIRING', label: `Expiring (${(stock ?? []).filter(expiring).length})` },
          ]}
        />
      </div>

      <div className="panel relative mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left">
          <thead className="border-b border-line text-[13px] text-muted">
            <tr>
              <th className="h-10 px-4 font-normal">Medicine</th>
              <th className="h-10 px-4 font-normal">In stock</th>
              <th className="h-10 px-4 font-normal">Next expiry</th>
              <th className="h-10 px-4 text-right font-normal">MRP per pack</th>
              <th className="h-10 px-4 font-normal">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="stagger divide-y divide-line">
            {rows.map((m) => {
              const next = usable(m.batches, month)[0];
              const n = inStock(m.batches, month);
              const dead = m.batches.filter((b) => b.quantity > 0 && b.expiry < month).reduce((sum, b) => sum + b.quantity, 0);
              return (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-medium">{m.name}</td>
                  <td className="px-4 py-3 tabular-nums">
                    <span className={low(m) ? 'text-warn' : ''}>
                      {n ? countOf(n, m.form) : 'Out of stock'}
                      {n && low(m) ? ', low' : ''}
                    </span>
                    {dead ? <span className="block text-sm text-bad">{countOf(dead, m.form)} expired, remove from shelf</span> : null}
                  </td>
                  <td className={`px-4 py-3 tabular-nums ${next && next.expiry <= soon ? 'text-warn' : ''}`}>{next ? expiryText(next.expiry) : '–'}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {next ? money(next.packPrice) : '–'}
                    {next && next.unitsPerPack > 1 ? <span className="block text-sm text-soft">pack of {next.unitsPerPack}</span> : null}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button type="button" className="btn btn-quiet h-8" onClick={() => { setCounts({}); setOpenId(m.id); }}>
                        Batches
                      </button>
                      <button type="button" className="btn btn-secondary h-8 px-3" onClick={() => setAdding(m)}>
                        Add
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!stock ? (
          note?.bad ? <p className="px-4 py-8 text-soft">Could not load the stock.</p> : <Loader text="Getting medicines ready…" />
        ) : !stock.length ? (
          <p className="px-4 py-8 text-soft">No medicines yet. Press Add stock and enter the details printed on the pack.</p>
        ) : !rows.length ? (
          <p className="px-4 py-8 text-soft">Nothing to show here.</p>
        ) : null}
      </div>

      {adding ? (
        <AddDialog
          stock={stock ?? []}
          medicine={adding === true ? null : adding}
          onClose={() => setAdding(null)}
          onAdded={(text) => {
            setAdding(null);
            setNote({ text });
            void load();
          }}
        />
      ) : null}
      {open ? (
        <Dialog title={open.name} askFirst={open.batches.some((b) => (counts[b.id] ?? String(b.quantity)) !== String(b.quantity))} onClose={() => setOpenId(null)} wide>
          <p className="mb-4 text-soft">After counting the shelf, type the real number and save it. Set 0 for stock you threw away.</p>
          <ul className="divide-y divide-line border-y border-line">
            {[...open.batches]
              .sort((a, b) => a.expiry.localeCompare(b.expiry))
              .map((b) => (
                <BatchRow key={b.id} batch={b} value={counts[b.id] ?? String(b.quantity)} onType={(v) => setCounts((c) => ({ ...c, [b.id]: v }))} expired={b.expiry < month} onSaved={load} />
              ))}
          </ul>
        </Dialog>
      ) : null}
    </>
  );
}

function BatchRow({ batch, value, onType, expired, onSaved }: { batch: Batch; value: string; onType: (value: string) => void; expired: boolean; onSaved: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <li className="py-3">
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await api(`/api/chemist/stock/batches/${batch.id}`, { method: 'PATCH', body: { quantity: value, was: batch.quantity } });
          } catch (err) {
            setError(errorText(err));
          }
          await onSaved();
          setBusy(false);
        }}
      >
        <span className="mr-auto tabular-nums">
          <span className="font-medium">{batch.batchNo}</span>
          <span className={`block text-sm ${expired ? 'text-bad' : 'text-soft'}`}>
            {expired ? 'Expired' : 'Expires'} {expiryText(batch.expiry)}, {money(batch.packPrice)} for {batch.unitsPerPack}
          </span>
        </span>
        <input className="field w-24 tabular-nums" inputMode="numeric" aria-label={`Quantity in batch ${batch.batchNo}`} maxLength={6} value={value} disabled={busy} onChange={(e) => onType(e.target.value.replace(/\D/g, ''))} />
        <button className="btn btn-secondary" disabled={busy || value === '' || Number(value) === batch.quantity}>
          Save
        </button>
      </form>
      {error ? <p className="mt-2 text-sm text-bad">{error}</p> : null}
    </li>
  );
}

const NEW_MEDICINE = '__new';

function AddDialog({ stock, medicine, onClose, onAdded }: { stock: StockItem[]; medicine: StockItem | null; onClose: () => void; onAdded: (text: string) => void }) {
  /** Pack size, price and warning level belong to a medicine, so they change with it. */
  const packOf = (m: StockItem | null | undefined) => {
    const last = m?.batches.at(-1);
    const form = (m?.form ?? 'TABLET') as Form;
    const tabs = form === 'TABLET' || form === 'CAPSULE';
    return {
      form,
      unitsPerPack: String(last?.unitsPerPack ?? (tabs ? 10 : 1)),
      packPrice: last ? String(last.packPrice / 100) : '',
      lowAt: String(m?.lowAt ?? (tabs ? 20 : 3)),
    };
  };
  const year = Number(clinicDate().slice(0, 4));
  const [f, setF] = useState({
    name: medicine?.name ?? '',
    batchNo: '',
    month: '',
    year: '',
    packs: '',
    ...packOf(medicine),
  });
  const [typing, setTyping] = useState(() => f.name !== '' && !stock.some((m) => m.name === f.name));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof f, digits?: boolean) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [key]: digits ? e.target.value.replace(/\D/g, '') : e.target.value });
  const strip = f.form === 'TABLET' || f.form === 'CAPSULE';
  const units = Number(f.packs) * Number(f.unitsPerPack);

  return (
    <Dialog title={medicine ? `Add ${medicine.name}` : 'Add stock'} onClose={onClose} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            const { month, year: y, ...rest } = f;
            const r = await api<{ name: string; quantity: number; form: Form }>('/api/chemist/stock', { body: { ...rest, expiry: `${y}-${month}` } });
            onAdded(`Added ${countOf(r.quantity, r.form)} of ${r.name}`);
          } catch (err) {
            setError(errorText(err));
            setBusy(false);
          }
        }}
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-6">
          {medicine ? null : (
            <>
              <div className="col-span-2 sm:col-span-4">
                <label>
                  <span className="label">Medicine, with strength</span>
                  <select
                    className="field"
                    value={typing ? NEW_MEDICINE : stock.some((m) => m.name === f.name) ? f.name : ''}
                    onChange={(e) => {
                      if (e.target.value === NEW_MEDICINE) {
                        setTyping(true);
                        if (!typing) setF({ ...f, name: '', ...packOf(null) });
                        return;
                      }
                      const known = stock.find((m) => m.name === e.target.value);
                      setTyping(false);
                      setF({ ...f, name: e.target.value, ...packOf(known) });
                    }}
                  >
                    <option value="" disabled>
                      Choose a medicine
                    </option>
                    {stock.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                    <option value={NEW_MEDICINE}>Not in the list, type it</option>
                  </select>
                </label>
                {typing ? (
                  <input
                    className="field mt-2"
                    required
                    maxLength={160}
                    aria-label="New medicine, with strength"
                    placeholder="Tab. Amlodipine 5 mg"
                    value={f.name}
                    onChange={(e) => setF({ ...f, name: e.target.value })}
                  />
                ) : null}
              </div>
              <label className="col-span-2">
                <span className="label">Type</span>
                <select
                  className="field"
                  value={f.form}
                  onChange={(e) => {
                    const form = e.target.value as Form;
                    const tabs = form === 'TABLET' || form === 'CAPSULE';
                    setF({ ...f, form, unitsPerPack: tabs ? '10' : '1', lowAt: tabs ? '20' : '3' });
                  }}
                >
                  {Object.entries(FORMS).map(([k, [label]]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className="col-span-2">
            <span className="label">Batch no.</span>
            <input className="field" required maxLength={40} value={f.batchNo} onChange={set('batchNo')} />
          </label>
          <fieldset className="col-span-2 sm:col-span-4">
            <legend className="label">Expiry</legend>
            <div className="grid grid-cols-2 gap-2">
              <select className="field" aria-label="Expiry month" required value={f.month} onChange={set('month')}>
                <option value="">Month</option>
                {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <select className="field" aria-label="Expiry year" required value={f.year} onChange={set('year')}>
                <option value="">Year</option>
                {Array.from({ length: 8 }, (_, i) => String(year + i)).map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </div>
          </fieldset>
          <label className="sm:col-span-2">
            <span className="label">{strip ? 'Strips received' : 'Packs received'}</span>
            <input className="field tabular-nums" inputMode="numeric" required maxLength={5} value={f.packs} onChange={set('packs', true)} />
          </label>
          <label className="sm:col-span-2">
            <span className="label">{strip ? 'In each strip' : 'In each pack'}</span>
            <input className="field tabular-nums" inputMode="numeric" required maxLength={4} value={f.unitsPerPack} onChange={set('unitsPerPack', true)} />
          </label>
          <label className="sm:col-span-2">
            <span className="label">{strip ? 'MRP of one strip, ₹' : 'MRP of one pack, ₹'}</span>
            <input className="field tabular-nums" inputMode="decimal" required maxLength={10} value={f.packPrice} onChange={(e) => setF({ ...f, packPrice: e.target.value.replace(/[^\d.]/g, '') })} />
          </label>
          <label className="col-span-2 sm:col-span-3">
            <span className="label">Warn me when only this many are left</span>
            <input className="field tabular-nums" inputMode="numeric" required maxLength={5} value={f.lowAt} onChange={set('lowAt', true)} />
          </label>
        </div>
        {error ? (
          <p role="alert" className="mt-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
            {error}
          </p>
        ) : null}
        <div className="mt-6 flex justify-end">
          <button className="btn btn-primary" disabled={busy}>
            {units ? `Add ${countOf(units, f.form)}` : 'Add stock'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
