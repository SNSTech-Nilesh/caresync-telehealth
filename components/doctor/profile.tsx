'use client';

import Loader from '@/components/loader';
import PublicProfile from '@/components/doctor/public-profile';

import { useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import type { DoctorProfileView } from '@/lib/types/booking';

type Key = 'fullName' | 'qualifications' | 'registrationNumber' | 'specialization' | 'clinicName' | 'clinicPhone' | 'clinicAddress';

const LETTERHEAD: { key: Key; label: string; required?: boolean; wide?: boolean }[] = [
  { key: 'fullName', label: 'Name', required: true },
  { key: 'qualifications', label: 'Qualifications' },
  { key: 'specialization', label: 'Speciality', required: true },
  { key: 'registrationNumber', label: 'Medical council registration number' },
  { key: 'clinicName', label: 'Clinic name' },
  { key: 'clinicPhone', label: 'Clinic phone' },
  { key: 'clinicAddress', label: 'Clinic address', required: true, wide: true },
];

export default function DoctorProfile() {
  const [form, setForm] = useState<DoctorProfileView | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ profile: DoctorProfileView }>('/api/doctor/profile')
      .then((r) => setForm(r.profile))
      .catch((err) => setNote({ text: errorText(err), bad: true }));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    try {
      const { schedules: _s, slotDurationMinutes: _d, id: _i, ...body } = form;
      setForm((await api<{ profile: DoctorProfileView }>('/api/doctor/profile', { method: 'PATCH', body })).profile);
      setNote({ text: 'Saved' });
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <h1 className="text-[34px] font-medium leading-10">Profile</h1>
      {!form ? (
        note ? <p className={`mt-6 ${note.bad ? 'text-bad' : 'text-soft'}`}>{note.text}</p> : <Loader text="Loading your profile…" />
      ) : (
        <form onSubmit={save} onChange={() => setNote(null)} className="mt-6">
          <fieldset disabled={busy} className="space-y-6">
          <section className="panel p-6">
            <h2 className="text-xl font-medium">Prescription letterhead</h2>
            <p className="text-sm text-soft">Printed at the top of every prescription. The name and address also appear on the patient website.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {LETTERHEAD.map((f) => (
                <label key={f.key} className={f.wide ? 'sm:col-span-2' : ''}>
                  <span className="label">{f.label}</span>
                  <input className="field" required={f.required} value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                </label>
              ))}
            </div>
          </section>
          <section className="panel p-6">
            <h2 className="text-xl font-medium">Patient website</h2>
            <div className="mt-5 space-y-4">
              <label className="block">
                <span className="label">About you</span>
                <textarea className="field" rows={3} maxLength={1000} value={form.bio ?? ''} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
              </label>
              <label className="block max-w-44">
                <span className="label">Consultation fee in rupees</span>
                <input
                  className="field tabular-nums"
                  inputMode="numeric"
                  required
                  value={form.consultationFee}
                  onChange={(e) => setForm({ ...form, consultationFee: Number(e.target.value.replace(/\D/g, '')) })}
                />
              </label>
              {(
                [
                  ['isOfflineEnabled', 'Accept clinic visits'],
                  ['isOnlineEnabled', 'Accept video calls'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2.5">
                  <input type="checkbox" className="size-4 accent-accent" checked={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />
                  {label}
                </label>
              ))}
            </div>
          </section>
          <div className="flex items-center gap-4">
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
            <span role="status" className={`text-sm ${note?.bad ? 'text-bad' : 'text-accent'}`}>
              {note?.text}
            </span>
          </div>
          </fieldset>
        </form>
      )}
      {form ? <PublicProfile /> : null}
    </div>
  );
}
