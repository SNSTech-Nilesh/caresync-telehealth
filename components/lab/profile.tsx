'use client';

import Loader from '@/components/loader';

import { useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { mobile } from '@/components/staff/visit-bits';

interface Profile {
  name: string;
  address: string | null;
  phone: string | null;
  mobile: string | null;
}

/** The laboratory's details, printed on the reports it sends. */
export default function LabProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  useEffect(() => {
    api<{ profile: Profile }>('/api/lab/profile')
      .then((r) => setProfile(r.profile))
      .catch((err) => setNote({ text: errorText(err), bad: true }));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setNote(null);
    try {
      await api('/api/lab/profile', { method: 'PATCH', body: { name: profile.name, address: profile.address ?? '', phone: profile.phone ?? '' } });
      setNote({ text: 'Saved' });
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(false);
    }
  };

  if (!profile) return note?.bad ? <p className="text-bad">{note.text}</p> : <Loader text="Getting your details…" />;

  return (
    <form onSubmit={save} className="max-w-xl space-y-5">
      <h1 className="text-[34px] font-medium leading-10">Laboratory details</h1>
      <label className="block">
        <span className="label">Laboratory name</span>
        <input className="field" required maxLength={100} disabled={busy} value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
      </label>
      <label className="block">
        <span className="label">Address</span>
        <input className="field" maxLength={200} disabled={busy} value={profile.address ?? ''} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
      </label>
      <label className="block">
        <span className="label">Phone for doctors to call</span>
        <input className="field tabular-nums" type="tel" maxLength={20} disabled={busy} value={profile.phone ?? ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
      </label>
      <p className="text-sm text-soft">Sign-in mobile: {profile.mobile ? mobile(profile.mobile) : '–'}. Ask the clinic to change it.</p>
      <p role="status" className={`text-sm empty:hidden ${note?.bad ? 'text-bad' : 'text-accent'}`}>{note?.text}</p>
      <button className="btn btn-primary h-10 px-4" disabled={busy}>
        Save
      </button>
    </form>
  );
}
