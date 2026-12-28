'use client';

import { useEffect, useState } from 'react';
import { addDays, clinicDate, formatDate } from '@/lib/clinic-time';
import type { TimeSlot, VisitType } from '@/lib/types/booking';

/** The first time someone could actually book, looked up live. */
export default function NextOpening({ type }: { type: VisitType }) {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const today = clinicDate();
      for (let i = 0; i < 7; i++) {
        const date = addDays(today, i);
        const res = await fetch(`/api/appointments?slots=true&date=${date}&type=${type}`);
        if (!res.ok || !active) return;
        const { slots } = (await res.json()) as { slots: TimeSlot[] };
        const slot = slots.find((s) => s.available && +new Date(s.isoString) > Date.now());
        if (slot) {
          const day = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : formatDate(date, { weekday: 'long' });
          if (active) setText(`${day}, ${slot.time}`);
          return;
        }
      }
      if (active) setText('Fully booked this week');
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, [type]);

  return (
    <a
      href="#book"
      className="mt-8 flex h-14 items-center justify-between gap-4 rounded-control bg-white px-4 text-ink transition-colors duration-150 hover:bg-accent-wash focus-visible:outline-white"
    >
      <span className="whitespace-nowrap text-sm text-soft">Next opening</span>
      <span className="whitespace-nowrap font-semibold tabular-nums">{text ?? '…'}</span>
    </a>
  );
}
