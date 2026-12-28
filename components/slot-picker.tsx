'use client';

import { useEffect, useRef, useState } from 'react';
import { addDays, clinicDate, formatDate } from '@/lib/clinic-time';
import { api, errorText } from '@/lib/api';
import type { TimeSlot, VisitType } from '@/lib/types/booking';

/** Day strip and open times. `showPastToday` lets reception reuse a slot from earlier today. */
export default function SlotPicker({
  type,
  value,
  onChange,
  showPastToday = false,
  version = 0,
  initialDate,
}: {
  type: VisitType;
  value: TimeSlot | null;
  onChange: (slot: TimeSlot | null) => void;
  showPastToday?: boolean;
  /** Change to reload, e.g. after a slot was taken by someone else. */
  version?: number;
  initialDate?: string;
}) {
  const today = clinicDate();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const [date, setDate] = useState(initialDate ?? today);
  const [picked, setPicked] = useState(Boolean(initialDate));
  const [state, setState] = useState<{ key: string; slots: TimeSlot[]; error?: string } | null>(null);
  const key = `${date}|${type}|${version}`;
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });

  useEffect(() => {
    let active = true;
    api<{ slots: TimeSlot[] }>(`/api/appointments?slots=true&date=${date}&type=${type}`)
      .then(({ slots }) => {
        const usable = slots.filter((s) => showPastToday || +new Date(s.isoString) > Date.now());
        if (!active) return;
        // The chosen time may have gone to someone else since it was picked.
        const { value, onChange } = latest.current;
        if (value && clinicDate(value.isoString) === date && !usable.some((s) => s.isoString === value.isoString && s.available)) onChange(null);
        // Until a day is chosen, skip ahead to the first one that still has an opening.
        if (!picked && !usable.some((s) => s.available) && date < addDays(clinicDate(), 6)) setDate(addDays(date, 1));
        else setState({ key, slots: usable });
      })
      .catch((err) => active && setState({ key, slots: [], error: errorText(err) }));
    return () => {
      active = false;
    };
  }, [date, type, key, showPastToday, picked]);

  const ready = state?.key === key;
  const slots = ready ? state.slots : [];
  const noon = (s: TimeSlot) => s.time.endsWith('AM');

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Day">
        {days.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === date}
            onClick={() => {
              setPicked(true);
              setDate(d);
              onChange(null);
            }}
            className={`flex h-[68px] cursor-pointer flex-col items-center justify-center rounded-control border transition-colors duration-150 ${
              d === date ? 'border-accent bg-accent text-white' : 'border-ink/20 bg-card hover:border-accent hover:bg-accent-wash'
            }`}
          >
            <span className={`text-xs leading-4 ${d === date ? 'text-white/85' : 'text-muted'}`}>
              {d === today ? 'Today' : formatDate(d, { weekday: 'short' })}
            </span>
            <span className="text-lg font-medium leading-6 tabular-nums">{Number(d.slice(8))}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 min-h-44" aria-live="polite">
        {!ready ? (
          <p className="text-soft">Checking open times…</p>
        ) : state.error ? (
          <p className="text-bad">{state.error}</p>
        ) : !slots.some((s) => s.available) ? (
          <p className="text-soft">No open times on {formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}. Try another day.</p>
        ) : (
          [
            ['Morning', slots.filter(noon)],
            ['Afternoon', slots.filter((s) => !noon(s))],
          ].map(([label, group]) =>
            (group as TimeSlot[]).length ? (
              <div key={label as string} className="mb-4">
                <p className="label mb-2">{label as string}</p>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-1.5">
                  {(group as TimeSlot[]).map((s) => {
                    const on = value?.isoString === s.isoString;
                    return (
                      <button
                        key={s.isoString}
                        type="button"
                        disabled={!s.available}
                        aria-pressed={on}
                        onClick={() => onChange(s)}
                        className={`h-11 rounded-control border text-[15px] tabular-nums transition-colors duration-150 ${
                          on
                            ? 'border-accent bg-accent font-medium text-white'
                            : s.available
                              ? 'cursor-pointer border-ink/20 bg-card hover:border-accent hover:bg-accent-wash'
                              : 'border-transparent bg-raised text-muted line-through decoration-1'
                        }`}
                      >
                        {s.time}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null
          )
        )}
      </div>
    </div>
  );
}
