import type { Medicine, Visit, Vitals } from '@/lib/types/booking';
import { ageFrom } from '@/lib/clinic-time';

const STATUS: Record<string, [string, string]> = {
  SCHEDULED: ['Booked', 'text-soft bg-raised'],
  CHECKED_IN: ['Waiting', 'text-accent bg-accent-wash'],
  COMPLETED: ['Seen', 'text-muted bg-raised'],
  CANCELLED: ['Cancelled', 'text-muted bg-raised'],
  NO_SHOW: ['Did not come', 'text-warn bg-warn-wash'],
};

export function StatusTag({ status }: { status: string }) {
  const [label, tone] = STATUS[status] ?? [status, 'text-soft bg-raised'];
  return <span className={`inline-block whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[13px] leading-5 ${tone}`}>{label}</span>;
}

export const visitName = (v: Pick<Visit<unknown>, 'bookedForName'> & { patient?: { name: string } }) =>
  v.bookedForName || v.patient?.name || 'Patient';

/** +919999900001 → 99999 00001 */
export const mobile = (n: string) => n.replace(/^\+91(\d{5})(\d{5})$/, '$1 $2');

export const ageSex = (v: Pick<Visit<unknown>, 'dateOfBirth' | 'gender'>) =>
  [ageFrom(v.dateOfBirth), v.gender].filter(Boolean).join(', ');

export const VITALS: { key: keyof Vitals; label: string; unit: string }[] = [
  { key: 'bloodPressure', label: 'BP', unit: 'mmHg' },
  { key: 'heartRate', label: 'Pulse', unit: 'bpm' },
  { key: 'oxygenSaturation', label: 'SpO2', unit: '%' },
  { key: 'bodyTemperature', label: 'Temp', unit: '°F' },
  { key: 'respiratoryRate', label: 'Resp. rate', unit: '/min' },
  { key: 'height', label: 'Height', unit: 'cm' },
  { key: 'weight', label: 'Weight', unit: 'kg' },
];

export function VitalsLine({ v }: { v: Vitals }) {
  const have = VITALS.filter((x) => v[x.key]);
  if (!have.length) return null;
  return (
    <p className="flex flex-wrap gap-x-4 text-sm tabular-nums text-soft">
      {have.map((x) => (
        <span key={x.key}>
          {x.label} <span className="text-ink">{v[x.key]}</span>
        </span>
      ))}
    </p>
  );
}

export function MedicineList({ items }: { items: Medicine[] }) {
  return (
    <ul className="max-w-xl text-sm">
      {items.map((m, i) => (
        <li key={i} className="flex flex-wrap justify-between gap-x-4">
          <span>{m.name}</span>
          <span className="tabular-nums text-soft">{[m.frequency, m.timing, m.duration].filter(Boolean).join(', ')}</span>
        </li>
      ))}
    </ul>
  );
}

export function VitalsFields({ value, onChange }: { value: Partial<Record<keyof Vitals, string>>; onChange: (key: keyof Vitals, v: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {VITALS.map((x) => (
        <label key={x.key}>
          <span className="label">
            {x.label} <span className="text-muted">{x.unit}</span>
          </span>
          <input className="field tabular-nums" maxLength={20} value={value[x.key] ?? ''} onChange={(e) => onChange(x.key, e.target.value)} />
        </label>
      ))}
    </div>
  );
}

export const vitalsOf = (v: Vitals) => Object.fromEntries(VITALS.map((x) => [x.key, v[x.key] ?? ''])) as Record<keyof Vitals, string>;
