'use client';

import { useState } from 'react';
import Segmented from '@/components/segmented';
import SlotPicker from '@/components/slot-picker';
import { api, errorText } from '@/lib/api';
import type { DoctorProfileView, TimeSlot, Visit, VisitType } from '@/lib/types/booking';

/** Move a booked visit to another free time, or switch it between video and the clinic. The new slot is always chosen from what is free. */
export default function ChangeVisit({ visit, doctor, onDone, onKeep }: { visit: Visit; doctor: DoctorProfileView; onDone: () => void; onKeep: () => void }) {
  const [type, setType] = useState<VisitType>(visit.appointmentType as VisitType);
  const [slot, setSlot] = useState<TimeSlot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!slot) return setError('Choose a new time.');
    setBusy(true);
    setError(null);
    try {
      await api(`/api/appointments/${visit.id}/reschedule`, { method: 'POST', body: { scheduledAt: slot.isoString, appointmentType: type } });
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 w-full space-y-5 rounded-control border border-line bg-wall p-5">
      <p className="font-medium">Change this visit</p>
      <Segmented
        label="Visit type"
        value={type}
        onChange={(v) => {
          setType(v);
          setSlot(null);
          setError(null);
        }}
        options={[
          { value: 'OFFLINE', label: 'At the clinic', disabled: !doctor.isOfflineEnabled },
          { value: 'ONLINE', label: 'Video call', disabled: !doctor.isOnlineEnabled },
        ]}
      />
      <SlotPicker type={type} value={slot} onChange={(s) => { setSlot(s); if (s) setError(null); }} />
      {error ? (
        <p role="alert" className="rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" disabled={busy || !slot} onClick={save}>
          {busy ? 'Saving…' : slot ? 'Save the new time' : 'Choose a free time'}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onKeep} disabled={busy}>
          Keep my visit as it is
        </button>
      </div>
    </div>
  );
}
