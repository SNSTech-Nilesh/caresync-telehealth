'use client';

import { useState } from 'react';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Day, month and year fields: quicker than paging a calendar back to a birth year. Reports YYYY-MM-DD, or '' until it is a real date. */
export default function BirthDate({ value, onChange, compact }: { value: string; onChange: (value: string) => void; compact?: boolean }) {
  const [parts, setParts] = useState(() => {
    const [y = '', m = '', d = ''] = value.split('-');
    return { d: d && String(Number(d)), m: m && String(Number(m)), y };
  });
  const size = compact ? '' : 'field-lg';

  const set = (patch: Partial<typeof parts>) => {
    const next = { ...parts, ...patch };
    setParts(next);
    const iso = `${next.y}-${next.m.padStart(2, '0')}-${next.d.padStart(2, '0')}`;
    const date = new Date(`${iso}T00:00:00Z`);
    const real = next.y.length === 4 && next.y >= '1900' && +date <= Date.now() && !Number.isNaN(+date) && date.toISOString().startsWith(iso);
    onChange(real ? iso : '');
  };
  const wrong = parts.d && parts.m && parts.y.length === 4 && !value;

  return (
    <fieldset>
      <legend className="label">Date of birth</legend>
      <div className="grid grid-cols-[56px_minmax(0,1fr)_76px] gap-2">
        <input
          className={`field ${size} tabular-nums`}
          inputMode="numeric"
          aria-label="Day of birth"
          placeholder="Day"
          maxLength={2}
          value={parts.d}
          onChange={(e) => set({ d: e.target.value.replace(/\D/g, '') })}
        />
        <select className={`field ${size}`} aria-label="Month of birth" value={parts.m} onChange={(e) => set({ m: e.target.value })}>
          <option value="">Month</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
        <input
          className={`field ${size} tabular-nums`}
          inputMode="numeric"
          aria-label="Year of birth"
          placeholder="Year"
          maxLength={4}
          value={parts.y}
          onChange={(e) => set({ y: e.target.value.replace(/\D/g, '') })}
        />
      </div>
      {wrong ? <p className="mt-1 text-sm text-bad">Check this date</p> : null}
    </fieldset>
  );
}
