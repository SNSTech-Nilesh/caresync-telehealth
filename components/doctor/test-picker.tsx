'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { KNOWN_TESTS, fromTestList, toTestList } from '@/lib/prescription/tests';

/** Tests to ask for: pick from the list, or type one that is not in it. Stored as one comma-separated line. */
export default function TestPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const chosen = toTestList(value);
  const [other, setOther] = useState('');
  const add = (test: string) => {
    const name = test.trim().slice(0, 80);
    if (!name || chosen.some((c) => c.toLowerCase() === name.toLowerCase())) return;
    onChange(fromTestList([...chosen, name]));
  };
  const remove = (test: string) => onChange(fromTestList(chosen.filter((c) => c !== test)));

  return (
    <div className="space-y-3">
      {chosen.length ? (
        <ul className="flex flex-wrap gap-2" aria-label="Tests asked for">
          {chosen.map((t) => (
            <li key={t} className="flex items-center gap-1 rounded-control border border-line bg-raised py-1 pl-3 pr-1 text-sm">
              {t}
              <button type="button" className="btn btn-quiet size-7 px-0" aria-label={`Remove ${t}`} onClick={() => remove(t)}>
                <X size={14} strokeWidth={1.5} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <select
          className="field w-full sm:w-80"
          aria-label="Add a test"
          value=""
          onChange={(e) => add(e.target.value)}
        >
          <option value="">Add a test…</option>
          {KNOWN_TESTS.filter((t) => !chosen.includes(t)).map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-2">
        <input
          className="field max-w-sm"
          placeholder="Other test, not in the list"
          aria-label="Other test"
          maxLength={80}
          value={other}
          onChange={(e) => setOther(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(other);
              setOther('');
            }
          }}
        />
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!other.trim()}
          onClick={() => {
            add(other);
            setOther('');
          }}
        >
          Add
        </button>
      </div>
    </div>
  );
}
