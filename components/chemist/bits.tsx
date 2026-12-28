import { openPdf } from '@/lib/api';
import type { PayMethod } from '@/lib/chemist/types';

export const METHOD: Record<PayMethod, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' };

export const openBill = (b: { id: string; number: number }) => openPdf({ title: `Bill ${b.number}`, url: `/api/chemist/sales/${b.id}/pdf` });

export function Note({ note }: { note: { text: string; bad?: boolean } | null }) {
  return (
    <div role="status" aria-live="polite">
      {note ? <p className={`mt-4 rounded-control px-3 py-2 text-sm ${note.bad ? 'bg-bad-wash text-bad' : 'bg-accent-wash text-accent'}`}>{note.text}</p> : null}
    </div>
  );
}
