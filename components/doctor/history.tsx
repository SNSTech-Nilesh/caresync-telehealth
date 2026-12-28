import { MedicineList, StatusTag, VitalsLine } from '@/components/staff/visit-bits';
import { openPdf } from '@/lib/api';
import { rxNumber } from '@/lib/prescription/frequency';
import { formatDate } from '@/lib/clinic-time';
import type { Medicine, PrescriptionFull, Visit } from '@/lib/types/booking';

/** One past visit: vitals, diagnosis, medicines, notes. */
export function HistoryEntry({ v, onRepeat }: { v: Visit<PrescriptionFull>; onRepeat?: (items: Medicine[]) => void }) {
  const rx = v.prescription?.status === 'ISSUED' ? v.prescription : null;
  return (
    <article className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-medium tabular-nums">{formatDate(v.scheduledAt)}</h3>
        {v.status === 'COMPLETED' ? (
          <span className="text-sm text-muted">{v.appointmentType === 'ONLINE' ? 'Video' : 'Clinic'}</span>
        ) : (
          <StatusTag status={v.status} />
        )}
      </div>
      {rx?.diagnosis || v.chiefComplaint ? <p>{rx?.diagnosis || v.chiefComplaint}</p> : null}
      <VitalsLine v={v} />
      {rx?.items.length ? <MedicineList items={rx.items} /> : null}
      {rx?.investigations ? <p className="text-sm text-soft">Tests: {rx.investigations}</p> : null}
      {rx?.advice ? <p className="whitespace-pre-line text-sm text-soft">Advice: {rx.advice}</p> : null}
      {v.doctorNotes ? <p className="whitespace-pre-line text-sm text-soft">Notes: {v.doctorNotes}</p> : null}
      {rx ? (
        <div className="flex gap-1">
          <button
            type="button"
            className="btn btn-quiet -ml-2 h-8"
            onClick={() => openPdf({ title: `Prescription ${rxNumber(rx.number)}`, url: `/api/prescriptions/${rx.id}/pdf` })}
          >
            Open prescription
          </button>
          {onRepeat && rx.items.length ? (
            <button type="button" className="btn btn-quiet h-8" onClick={() => onRepeat(rx.items)}>
              Repeat medicines
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
