'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import Dialog from '@/components/dialog';
import { METHOD, openBill } from '@/components/chemist/bits';
import MedicinePicker from '@/components/chemist/medicine-picker';
import { ageSex, mobile } from '@/components/staff/visit-bits';
import { api, errorText } from '@/lib/api';
import { clinicDate, formatDate } from '@/lib/clinic-time';
import { allocate, countOf, courseCount, expiryText, inStock, medicineKey, money, usable } from '@/lib/chemist/medicine';
import { parseDoses, rxNumber } from '@/lib/prescription/frequency';
import type { Bill, PayMethod, RxDetail, StockItem } from '@/lib/chemist/types';

interface Line {
  on: boolean;
  medicine: StockItem | null;
  quantity: string;
}
type Item = RxDetail['items'][number];

const DOSE_TIMES = ['Morning', 'Noon', 'Night'];
const doseText = (f: string) =>
  parseDoses(f)
    ?.map((n, i) => (n === '0' ? null : `${n} ${DOSE_TIMES[i].toLowerCase()}`))
    .filter(Boolean)
    .join(', ') ?? f;

/** What is still needed, when the prescription says so and the medicine is counted in tablets. */
function suggest(item: Item, m: StockItem | null): string {
  if (!m) return '';
  if (m.form !== 'TABLET' && m.form !== 'CAPSULE') return '1';
  const course = courseCount(item.frequency, item.duration);
  return course ? String(Math.max(course - item.given, 0) || course) : '';
}

/** The chemist ticks each medicine as it is picked, checks the count, takes payment and makes the bill. */
export default function Give({ rx, onSold, onFailed, onChanged }: { rx: RxDetail; onSold: (bill: Bill) => void; onFailed: (text: string) => void; onChanged: () => void }) {
  const month = clinicDate().slice(0, 7);
  const [lines, setLines] = useState<Record<string, Line>>(() =>
    Object.fromEntries(rx.items.map((i) => [i.id, { on: false, medicine: i.match, quantity: suggest(i, i.match) }]))
  );
  const [picking, setPicking] = useState<Item | null>(null);
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (id: string, patch: Partial<Line>) => {
    setError(null);
    setLines((l) => ({ ...l, [id]: { ...l[id], ...patch } }));
  };

  // Lines that use the same medicine share its stock, so they are priced in order.
  const left = new Map<string, StockItem['batches']>();
  const priced = new Map<string, number | null>();
  for (const i of rx.items) {
    const { on, medicine, quantity } = lines[i.id];
    if (!medicine || !Number(quantity)) continue;
    const batches = (left.get(medicine.id) ?? medicine.batches).map((b) => ({ ...b }));
    const parts = allocate(batches, Number(quantity), month);
    priced.set(i.id, parts ? parts.reduce((sum, p) => sum + p.amount, 0) : null);
    if (on && parts) {
      for (const p of parts) p.batch.quantity -= p.quantity;
      left.set(medicine.id, batches);
    }
  }

  const ticked = rx.items.filter((i) => lines[i.id].on);
  const canTick = (i: Item) => Boolean(lines[i.id].medicine && inStock(lines[i.id].medicine!.batches, month));
  const pending = rx.items.filter((i) => !i.given && canTick(i));
  const all = pending.length > 0 && pending.every((i) => lines[i.id].on);
  const total = ticked.reduce((sum, i) => sum + (priced.get(i.id) ?? 0), 0);

  const checkout = () => {
    const noCount = ticked.find((i) => !Number(lines[i.id].quantity));
    const short = ticked.find((i) => priced.get(i.id) === null);
    if (noCount) return setError(`Enter how many of ${lines[noCount.id].medicine!.name} to give.`);
    if (short) return setError(`There is not enough ${lines[short.id].medicine!.name} in stock. Lower the quantity or choose another.`);
    setError(null);
    setPaying(true);
  };

  const sell = async (paymentMethod: PayMethod) => {
    setBusy(true);
    try {
      const { bill } = await api<{ bill: Bill }>('/api/chemist/sales', {
        body: {
          prescriptionId: rx.id,
          revision: rx.revision,
          seen: rx.seen,
          paymentMethod,
          lines: ticked.map((i) => ({ itemId: i.id, medicineId: lines[i.id].medicine!.id, quantity: Number(lines[i.id].quantity) })),
        },
      });
      onSold(bill);
    } catch (err) {
      onFailed(errorText(err)); // the stock or the prescription may have moved on, so it is read again
    } finally {
      setPaying(false);
      setBusy(false);
    }
  };

  const close = async (closed: boolean) => {
    if (closed && !confirm('Close this prescription without giving the rest?')) return;
    setBusy(true);
    try {
      await api(`/api/chemist/prescriptions/${rx.id}/close`, { body: { closed } });
      setError(null);
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const who = [ageSex(rx), mobile(rx.phoneNumber)].filter(Boolean).join(', ');

  return (
    <div className="space-y-6">
      <section className="panel" aria-label="Medicines to give">
        <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-xl font-medium leading-7">{rx.patientName}</h2>
            <p className="text-sm tabular-nums text-soft">{who}</p>
          </div>
          <p className="text-sm tabular-nums text-soft sm:text-right">
            {rxNumber(rx.number)}, {formatDate(rx.issuedAt)}
            <span className="block">{rx.doctorName}</span>
          </p>
        </header>
        {rx.revision > 0 ? <p className="border-b border-line bg-warn-wash px-5 py-2 text-sm text-warn">The doctor changed this prescription. This is the latest version.</p> : null}

        <div className="flex min-h-12 items-center border-b border-line px-5">
          <label className={`flex items-center gap-3 py-2 ${pending.length ? 'cursor-pointer' : 'text-muted'}`}>
            <Tick
              checked={all}
              disabled={!pending.length}
              onChange={(on) => {
                setError(null);
                setLines((l) => ({ ...l, ...Object.fromEntries(pending.map((i) => [i.id, { ...l[i.id], on }])) }));
              }}
            />
            Select all in stock
          </label>
        </div>

        <ul className="divide-y divide-line">
          {rx.items.map((i) => {
            const { on, medicine, quantity } = lines[i.id];
            const stock = medicine ? inStock(medicine.batches, month) : 0;
            const next = medicine ? usable(medicine.batches, month)[0] : undefined;
            const different = medicine && medicineKey(medicine.name) !== medicineKey(i.name);
            const price = priced.get(i.id);
            const course = courseCount(i.frequency, i.duration);
            return (
              <li key={i.id} className={`grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 gap-y-3 px-5 py-4 sm:grid-cols-[20px_minmax(0,1fr)_88px_80px] ${on ? 'bg-accent-wash/50' : ''}`}>
                <span className="pt-0.5">
                  <Tick checked={on} disabled={!stock} label={`Give ${i.name}`} onChange={(v) => set(i.id, { on: v })} />
                </span>
                <div>
                  <p className="font-medium">{i.name}</p>
                  <p className="text-sm text-soft">{[doseText(i.frequency), i.timing, i.duration].filter(Boolean).join(' · ')}</p>
                  {i.note ? <p className="text-sm text-soft">{i.note}</p> : null}
                  {i.given ? (
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-accent">
                      <Check size={16} strokeWidth={1.5} /> {i.given}
                      {course ? ` of ${course}` : ''} already given
                    </p>
                  ) : null}
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    {!medicine ? (
                      <span className="text-warn">Not in your stock list</span>
                    ) : !stock ? (
                      <span className="text-warn">{different ? `${medicine.name}: out of stock` : 'Out of stock'}</span>
                    ) : (
                      <span className="tabular-nums text-soft">
                        {different ? <span className="font-medium text-ink">{medicine.name}, </span> : null}
                        {countOf(stock, medicine.form)} in stock, expires {expiryText(next!.expiry)}
                      </span>
                    )}
                    <button type="button" className="cursor-pointer font-medium text-accent underline-offset-4 hover:underline" onClick={() => setPicking(i)}>
                      {stock ? 'Change' : 'Choose another'}
                    </button>
                  </p>
                  {different ? <p className="mt-1 text-sm text-warn">Not the medicine written by the doctor. Confirm with the doctor first.</p> : null}
                </div>
                {medicine && stock ? (
                  <div className="flex items-start gap-4 max-sm:col-start-2 sm:contents">
                    <label className="max-sm:w-24">
                      <span className="sr-only">Quantity of {i.name}</span>
                      <input
                        className={`field tabular-nums ${price === null ? 'border-bad' : ''}`}
                        inputMode="numeric"
                        placeholder="Qty"
                        maxLength={4}
                        value={quantity}
                        onChange={(e) => set(i.id, { quantity: e.target.value.replace(/\D/g, '') })}
                      />
                    </label>
                    <p className="pt-2 text-right font-medium tabular-nums">{price === null ? <span className="text-sm font-normal text-bad">Too many</span> : price ? money(price) : '–'}</p>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {error ? (
          <p role="alert" className="mx-5 mb-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
            {error}
          </p>
        ) : null}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
          {rx.closed ? (
            <button type="button" className="btn btn-quiet -ml-2" disabled={busy} onClick={() => close(false)}>
              Reopen
            </button>
          ) : rx.state !== 'DONE' ? (
            <button type="button" className="btn btn-quiet -ml-2" disabled={busy} onClick={() => close(true)}>
              {rx.seen ? 'Close without the rest' : 'Close without giving'}
            </button>
          ) : (
            <span className="text-sm text-soft">Everything on this prescription was given</span>
          )}
          <div className="flex items-center gap-4">
            <span className="tabular-nums">
              <span className="text-soft">Total</span> <span className="text-xl font-semibold">{money(total)}</span>
            </span>
            <button type="button" className="btn btn-primary" disabled={!ticked.length || busy} onClick={checkout}>
              {ticked.length ? `Give ${ticked.length} ${ticked.length === 1 ? 'medicine' : 'medicines'}` : 'Tick medicines to give'}
            </button>
          </div>
        </footer>
      </section>

      {rx.bills.length ? (
        <section className="panel p-5">
          <h2 className="text-lg font-medium">Earlier bills for {rx.patientName}</h2>
          <ul className="mt-2 divide-y divide-line">
            {rx.bills.map((b) => (
              <li key={b.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="tabular-nums">
                    {formatDate(b.createdAt)} <span className="text-soft">{rxNumber(b.prescriptionNumber)}</span>
                    {b.cancelledAt ? <span className="text-bad"> Cancelled</span> : null}
                  </p>
                  <p className="text-sm text-soft">{b.items.map((x) => `${x.name} × ${x.quantity}`).join(', ')}</p>
                </div>
                <button type="button" className="btn btn-quiet h-8 tabular-nums" onClick={() => openBill(b)}>
                  Bill {b.number}, {money(b.total)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {picking ? (
        <MedicinePicker
          prescribed={picking.name}
          month={month}
          onClose={() => setPicking(null)}
          onPick={(medicine) => {
            set(picking.id, { medicine, quantity: suggest(picking, medicine), on: true });
            setPicking(null);
          }}
        />
      ) : null}
      {paying ? (
        <Dialog title={`Collect ${money(total)}`} onClose={() => (busy ? undefined : setPaying(false))}>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {ticked.map((i) => (
              <li key={i.id} className="flex justify-between gap-4 py-2 tabular-nums">
                <span>
                  {lines[i.id].medicine!.name} × {lines[i.id].quantity}
                </span>
                <span>{money(priced.get(i.id) ?? 0)}</span>
              </li>
            ))}
          </ul>
          <p className="label mt-5">Paid by</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(METHOD) as PayMethod[]).map((m) => (
              <button key={m} type="button" className="btn btn-secondary h-11" disabled={busy} onClick={() => sell(m)}>
                {METHOD[m]}
              </button>
            ))}
          </div>
          <p className="mt-4 text-sm text-soft">{busy ? 'Making the bill…' : 'This makes the bill and takes the medicines out of stock.'}</p>
        </Dialog>
      ) : null}
    </div>
  );
}

function Tick({ checked, onChange, disabled, label }: { checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; label?: string }) {
  return <input type="checkbox" className="size-5 cursor-pointer accent-accent disabled:cursor-not-allowed" aria-label={label} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />;
}
