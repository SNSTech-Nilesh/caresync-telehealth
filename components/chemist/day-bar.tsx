import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, clinicDate, formatDate } from '@/lib/clinic-time';

export default function DayBar({ date, onChange, title }: { date: string; onChange: (date: string) => void; title?: string }) {
  const today = clinicDate();
  return (
    <>
      <div className="flex items-center gap-1">
        <button type="button" className="btn btn-secondary size-9 px-0" aria-label="Previous day" onClick={() => onChange(addDays(date, -1))}>
          <ChevronLeft size={18} strokeWidth={1.5} />
        </button>
        <button type="button" className="btn btn-secondary size-9 px-0" aria-label="Next day" disabled={date >= today} onClick={() => onChange(addDays(date, 1))}>
          <ChevronRight size={18} strokeWidth={1.5} />
        </button>
      </div>
      <h1 className="mr-auto text-[34px] font-medium leading-10">{title ?? formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
      {date !== today || title ? (
        <button type="button" className="btn btn-quiet" onClick={() => onChange(today)}>
          Back to today
        </button>
      ) : null}
    </>
  );
}
