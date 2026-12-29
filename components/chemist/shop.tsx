'use client';

import Loader from '@/components/loader';

import { useEffect, useState } from 'react';
import { Note } from '@/components/chemist/bits';
import { api, errorText } from '@/lib/api';

const FIELDS = [
  ['name', 'Shop name', 100],
  ['address', 'Address', 200],
  ['phone', 'Phone', 30],
  ['licenceNumber', 'Drug licence no.', 80],
  ['gstin', 'GSTIN', 15],
] as const;
type Shop = Record<(typeof FIELDS)[number][0], string>;

export default function Shop() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  useEffect(() => {
    api<{ shop: Partial<Record<keyof Shop, string | null>> | null }>('/api/chemist/shop')
      .then((r) => setShop(Object.fromEntries(FIELDS.map(([k]) => [k, r.shop?.[k] ?? ''])) as Shop))
      .catch((err) => setNote({ text: errorText(err), bad: true }));
  }, []);

  return (
    <div className="max-w-xl">
      <h1 className="text-[34px] font-medium leading-10">Shop details</h1>
      <p className="mt-1 text-soft">Printed at the top of every bill.</p>
      {shop ? (
        <form
          className="panel mt-6 p-6"
          onChange={() => setNote(null)}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setNote(null);
            try {
              await api('/api/chemist/shop', { method: 'PUT', body: shop });
              setNote({ text: 'Saved' });
            } catch (err) {
              setNote({ text: errorText(err), bad: true });
            }
            setBusy(false);
          }}
        >
          <fieldset disabled={busy} className="space-y-4">
          {FIELDS.map(([k, label, max]) => (
            <label key={k} className="block">
              <span className="label">{label}</span>
              <input className="field" required={k === 'name'} maxLength={max} value={shop[k]} onChange={(e) => setShop({ ...shop, [k]: e.target.value })} />
            </label>
          ))}
          <button className="btn btn-primary" disabled={busy}>
            Save
          </button>
          </fieldset>
        </form>
      ) : note?.bad ? null : (
        <Loader text="Getting shop details ready…" />
      )}
      <Note note={note} />
    </div>
  );
}
