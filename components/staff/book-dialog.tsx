'use client';

import { useState } from 'react';
import BirthDate from '@/components/birth-date';
import Dialog, { CloseButton } from '@/components/dialog';
import Segmented from '@/components/segmented';
import SlotPicker from '@/components/slot-picker';
import { VitalsFields } from '@/components/staff/visit-bits';
import { api, errorText } from '@/lib/api';
import { clinicDate, formatDate, formatTime } from '@/lib/clinic-time';
import type { ConfirmedBooking, TimeSlot, Vitals } from '@/lib/types/booking';

type Mode = 'WALK_IN' | 'OFFLINE' | 'ONLINE';

/** Adds a patient from the desk: straight into the queue, or into an open time. */
export default function BookDialog({
  freedSlot,
  onClose,
  onBooked,
}: {
  /** A time released by a no-show, offered to the next patient. */
  freedSlot?: { iso: string; type: 'OFFLINE' | 'ONLINE' };
  onClose: () => void;
  onBooked: (a: ConfirmedBooking) => void;
}) {
  const [mode, setMode] = useState<Mode>(freedSlot?.type ?? 'WALK_IN');
  const [slot, setSlot] = useState<TimeSlot | null>(
    freedSlot ? { isoString: freedSlot.iso, time: formatTime(freedSlot.iso), available: true } : null
  );
  const [form, setForm] = useState({ phone: '', name: '', forName: '', relation: 'Child', gender: '', dateOfBirth: '', reason: '' });
  const [family, setFamily] = useState(false);
  const [arrived, setArrived] = useState(Boolean(freedSlot && freedSlot.type === 'OFFLINE'));
  const [vitals, setVitals] = useState<Partial<Record<keyof Vitals, string>>>({});
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value });
  const slotIsToday = slot ? clinicDate(slot.isoString) === clinicDate() : false;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode !== 'WALK_IN' && !slot) return setError('Choose a time.');
    setBusy(true);
    setError(null);
    try {
      const { appointment } = await api<{ appointment: ConfirmedBooking }>('/api/appointments', {
        body: {
          patientPhone: form.phone,
          patientName: form.name,
          bookedForName: family ? form.forName : undefined,
          relation: family ? form.relation : 'Self',
          gender: form.gender,
          dateOfBirth: form.dateOfBirth,
          chiefComplaint: form.reason,
          vitals,
          ...(mode === 'WALK_IN'
            ? { walkIn: true }
            : { appointmentType: mode, scheduledAt: slot!.isoString, checkInNow: mode === 'OFFLINE' && slotIsToday && arrived }),
        },
      });
      onBooked(appointment);
    } catch (err) {
      setError(errorText(err));
      setVersion((v) => v + 1); // the time may have just gone to someone else
      setBusy(false);
    }
  };

  return (
    <Dialog title={freedSlot ? `Give the ${formatTime(freedSlot.iso)} slot to someone else` : 'Add a patient'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-5">
        {freedSlot ? null : (
          <Segmented
            label="Booking type"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setSlot(null);
              setError(null);
            }}
            options={[
              { value: 'WALK_IN', label: 'Walk-in now' },
              { value: 'OFFLINE', label: 'Clinic visit' },
              { value: 'ONLINE', label: 'Video call' },
            ]}
          />
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className="label">Mobile number</span>
            <input className="field tabular-nums" type="tel" required autoFocus value={form.phone} onChange={set('phone')} />
          </label>
          <label>
            <span className="label">{family ? 'Account holder’s name' : 'Patient’s name'}</span>
            <input className="field" required value={form.name} onChange={set('name')} />
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="size-4 accent-accent" checked={family} onChange={(e) => setFamily(e.target.checked)} />
            This visit is for a family member on the same number
          </label>
          {family ? (
            <>
              <label>
                <span className="label">Patient’s name</span>
                <input className="field" required value={form.forName} onChange={set('forName')} />
              </label>
              <label>
                <span className="label">Relation</span>
                <select className="field" value={form.relation} onChange={set('relation')}>
                  {['Child', 'Parent', 'Spouse', 'Sibling', 'Other'].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            </>
          ) : null}
          <BirthDate compact value={form.dateOfBirth} onChange={(dateOfBirth) => setForm((f) => ({ ...f, dateOfBirth }))} />
          <label>
            <span className="label">Sex</span>
            <select className="field" value={form.gender} onChange={set('gender')}>
              <option value="">Not given</option>
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </select>
          </label>
          <label className="sm:col-span-2">
            <span className="label">Reason for the visit</span>
            <input className="field" maxLength={1000} value={form.reason} onChange={set('reason')} />
          </label>
        </div>

        {mode !== 'WALK_IN' ? <SlotPicker key={mode} type={mode} value={slot} onChange={(s) => {
          setSlot(s);
          if (s) setError(null);
        }} showPastToday version={version} initialDate={freedSlot ? clinicDate(freedSlot.iso) : undefined} /> : null}
        {mode === 'OFFLINE' && slotIsToday ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-accent" checked={arrived} onChange={(e) => setArrived(e.target.checked)} />
            The patient is here, give a token now
          </label>
        ) : null}

        <details>
          <summary className="cursor-pointer text-sm text-soft hover:text-ink">Add vitals</summary>
          <div className="mt-3">
            <VitalsFields value={vitals} onChange={(k, v) => setVitals({ ...vitals, [k]: v })} />
          </div>
        </details>

        {error ? (
          <p role="alert" className="rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <CloseButton />
          <button className="btn btn-primary" disabled={busy}>
            {busy
              ? 'Saving…'
              : mode === 'WALK_IN'
                ? 'Give token'
                : slot
                  ? `Book ${formatDate(slot.isoString, { day: 'numeric', month: 'short' })}, ${slot.time}`
                  : 'Book'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
