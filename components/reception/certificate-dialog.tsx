'use client';

import { useState } from 'react';
import Dialog from '@/components/dialog';
import { visitName } from '@/components/staff/visit-bits';
import { api, downloadFile, errorText } from '@/lib/api';
import { clinicDate } from '@/lib/clinic-time';
import type { Visit } from '@/lib/types/booking';

/** Makes a medical certificate for a patient who asks reception for one, then downloads it to hand over. */
export default function CertificateDialog({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const [from, setFrom] = useState(clinicDate());
  const [days, setDays] = useState('2');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ id: string; number: number } | null>(null);

  const fileName = (number: number) => `Medical-certificate-${number}.pdf`;

  const issue = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { certificate } = await api<{ certificate: { id: string; number: number } }>(`/api/appointments/${visit.id}/certificate`, {
        body: { restFrom: from, restDays: days, reason },
      });
      setMade(certificate);
      await downloadFile(`/api/certificates/${certificate.id}/pdf`, fileName(certificate.number));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const again = async () => {
    if (!made) return;
    setBusy(true);
    setError(null);
    try {
      await downloadFile(`/api/certificates/${made.id}/pdf`, fileName(made.number));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={`Medical certificate for ${visitName(visit)}`} askFirst={!made} onClose={onClose}>
      {made ? (
        <div>
          <p className="rounded-control bg-accent-wash px-3 py-2 text-sm text-accent">
            Certificate no. {made.number} is ready and has been downloaded. Hand it over to the patient.
          </p>
          <button type="button" className="btn btn-secondary mt-5 h-10 px-4" disabled={busy} onClick={again}>
            Download again
          </button>
        </div>
      ) : (
        <form onSubmit={issue} className="space-y-4">
          <label className="block">
            <span className="label">Rest from</span>
            <input className="field" type="date" required disabled={busy} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="block">
            <span className="label">Number of days of rest</span>
            <input className="field tabular-nums" inputMode="numeric" required disabled={busy} value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="block">
            <span className="label">Remarks (optional)</span>
            <input className="field" maxLength={200} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <p className="text-sm text-soft">The doctor’s name, registration number and signature line are printed from their profile.</p>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <div className="flex justify-end">
            <button className="btn btn-primary h-10 px-4" disabled={busy}>
              Make and download
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
