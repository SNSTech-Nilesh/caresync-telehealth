'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useState } from 'react';
import Segmented from '@/components/segmented';
import { mobile } from '@/components/staff/visit-bits';
import { api, errorText } from '@/lib/api';

interface Member {
  id: string;
  name: string;
  phoneNumber: string;
  role: 'RECEPTIONIST' | 'CHEMIST';
}

const PLACE = { RECEPTIONIST: ['Reception', '/reception'], CHEMIST: ['Chemist', '/chemist'] } as const;

export default function Staff() {
  const [staff, setStaff] = useState<Member[] | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState<Member['role']>('RECEPTIONIST');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      setStaff((await api<{ staff: Member[] }>('/api/staff')).staff);
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void load();
  }, [load]);

  const act = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNote(null);
    try {
      const text = await fn();
      await load();
      setNote({ text });
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    void act(async () => {
      const { member } = await api<{ member: Member }>('/api/staff', { body: { name, phone, role } });
      setName('');
      setPhone('');
      return `${member.name} can now sign in at ${PLACE[member.role][1]} with ${mobile(member.phoneNumber)}`;
    });
  };

  const remove = (m: Member) => {
    if (!confirm(`Remove ${m.name}’s access?`)) return;
    void act(async () => {
      await api(`/api/staff/${m.id}`, { method: 'DELETE' });
      return `${m.name} no longer has access`;
    });
  };

  return (
    <div className="max-w-3xl">
      <h1 className="text-[34px] font-medium leading-10">Staff</h1>
      <form onSubmit={add} className="panel mt-6 p-6">
        <h2 className="text-xl font-medium">Add a staff member</h2>
        <p className="text-sm text-soft">They sign in at {PLACE[role][1]} with this number and an SMS code.{' '}
          {role === 'CHEMIST' ? 'They see medicines and patient contact details, not the diagnosis or your notes.' : 'They cannot see earnings or your notes.'}</p>
        <div className="mt-5">
          <Segmented
            label="Works at"
            value={role}
            onChange={setRole}
            options={[
              { value: 'RECEPTIONIST', label: 'Reception' },
              { value: 'CHEMIST', label: 'Chemist' },
            ]}
          />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label>
            <span className="label">Name</span>
            <input className="field" required disabled={busy} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span className="label">Mobile number</span>
            <input className="field tabular-nums" type="tel" required disabled={busy} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <button className="btn btn-primary h-10" disabled={busy}>
            Add
          </button>
        </div>
        <p role="status" className={`mt-4 text-sm empty:hidden ${note?.bad ? 'text-bad' : 'text-accent'}`}>
          {note?.text}
        </p>
      </form>

      <h2 className="mb-2 mt-8 text-xl font-medium">Staff access</h2>
      {!staff ? (
        note?.bad ? null : <Loader text="Loading staff…" />
      ) : !staff.length ? (
        <p className="text-soft">No staff yet.</p>
      ) : (
        <ul className="panel divide-y divide-line">
          {staff.map((m) => (
            <li key={m.id} className="flex min-h-16 items-center gap-4 px-5 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{m.name}</span>
                <span className="block text-sm tabular-nums text-soft">{PLACE[m.role][0]}, {mobile(m.phoneNumber)}</span>
              </span>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => remove(m)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
