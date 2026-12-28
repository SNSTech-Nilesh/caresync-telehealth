'use client';

import Loader from '@/components/loader';

import { useEffect, useState } from 'react';
import Dialog from '@/components/dialog';
import { api, errorText } from '@/lib/api';
import { countOf, inStock } from '@/lib/chemist/medicine';
import type { StockItem } from '@/lib/chemist/types';

/** Chooses a stocked medicine by hand when the prescribed name has no exact match. */
export default function MedicinePicker({ prescribed, month, onPick, onClose }: { prescribed?: string; month: string; onPick: (m: StockItem) => void; onClose: () => void }) {
  const [stock, setStock] = useState<StockItem[] | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ stock: StockItem[] }>('/api/chemist/stock')
      .then((r) => setStock(r.stock))
      .catch((err) => setError(errorText(err)));
  }, []);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (stock ?? []).filter((m) => inStock(m.batches, month) && words.every((w) => m.name.toLowerCase().includes(w)));

  return (
    <Dialog title="Choose from stock" askFirst={false} onClose={onClose}>
      <p className="mb-4 text-soft">
        {prescribed ? (
          <>
            Prescribed: <span className="font-medium text-ink">{prescribed}</span>
          </>
        ) : (
          'Any medicine in stock can be given.'
        )}
      </p>
      <input className="field" type="search" autoFocus aria-label="Search stock" placeholder="Search medicines" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto border-y border-line">
        {found.slice(0, 60).map((m) => (
          <li key={m.id}>
            <button type="button" className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 px-2 py-2 text-left hover:bg-raised" onClick={() => onPick(m)}>
              <span>{m.name}</span>
              <span className="shrink-0 text-sm tabular-nums text-soft">{countOf(inStock(m.batches, month), m.form)}</span>
            </button>
          </li>
        ))}
        {stock && !found.length ? <li className="px-2 py-4 text-soft">Nothing in stock matches. Add it under Stock first.</li> : null}
        {!stock && !error ? <li><Loader text="Getting medicines ready…" /></li> : null}
        {error ? <li className="px-2 py-4 text-soft">{error}</li> : null}
      </ul>
    </Dialog>
  );
}
