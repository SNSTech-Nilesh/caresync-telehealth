'use client';

import Loader from '@/components/loader';

import { useCallback, useEffect, useState } from 'react';
import { mobile } from '@/components/staff/visit-bits';
import { api, errorText } from '@/lib/api';
import { KNOWN_TESTS, toTestList } from '@/lib/prescription/tests';

interface LabView {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  mobile: string | null;
  tests: string[];
}

interface Form {
  name: string;
  address: string;
  phone: string;
  mobile: string;
  chosen: string[];
  other: string;
}

const blank: Form = { name: '', address: '', phone: '', mobile: '', chosen: [], other: '' };

/** The laboratories tests are sent to. Reception picks the lab for each test; a lab only sees its own tests. */
export default function Labs() {
  const [labs, setLabs] = useState<LabView[] | null>(null);
  const [editing, setEditing] = useState<LabView | 'NEW' | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      setLabs((await api<{ labs: LabView[] }>('/api/labs')).labs);
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server; state is set after the response
    void load();
  }, [load]);

  const open = (target: LabView | 'NEW') => {
    setNote(null);
    setEditing(target);
    if (target === 'NEW') return setForm(blank);
    const known = target.tests.filter((t) => (KNOWN_TESTS as readonly string[]).includes(t));
    const other = target.tests.filter((t) => !(KNOWN_TESTS as readonly string[]).includes(t));
    setForm({
      name: target.name,
      address: target.address ?? '',
      phone: target.phone ?? '',
      mobile: target.mobile ? mobile(target.mobile) : '',
      chosen: known,
      other: other.join(', '),
    });
  };

  const toggle = (test: string) =>
    setForm((f) => ({ ...f, chosen: f.chosen.includes(test) ? f.chosen.filter((t) => t !== test) : [...f.chosen, test] }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    const tests = [...new Set([...form.chosen, ...toTestList(form.other)])];
    try {
      if (editing === 'NEW') {
        const { lab } = await api<{ lab: LabView }>('/api/labs', {
          body: { name: form.name, address: form.address, phone: form.phone, mobile: form.mobile, tests },
        });
        setNote({ text: `${lab.name} can now sign in at Laboratory with ${mobile(lab.mobile ?? '')}` });
      } else if (editing) {
        await api(`/api/labs/${editing.id}`, { method: 'PATCH', body: { name: form.name, address: form.address, phone: form.phone, tests } });
        setNote({ text: `${form.name} saved` });
      }
      setEditing(null);
      await load();
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (lab: LabView) => {
    if (!confirm(`Remove ${lab.name}? Its sign-in will stop working.`)) return;
    setBusy(true);
    setNote(null);
    try {
      await api(`/api/labs/${lab.id}`, { method: 'DELETE' });
      setNote({ text: `${lab.name} removed` });
      await load();
    } catch (err) {
      setNote({ text: errorText(err), bad: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-medium">Laboratories</h2>
      <p className="mt-1 text-sm text-soft">Tests on a prescription are sent to a lab that does them. Add each lab with the tests it does.</p>

      {editing ? (
        <form onSubmit={save} className="panel mt-5 space-y-5 p-6">
          <h3 className="text-lg font-medium">{editing === 'NEW' ? 'Add a laboratory' : `Edit ${editing.name}`}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="label">Laboratory name</span>
              <input className="field" required maxLength={100} disabled={busy} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label>
              <span className="label">Lab phone (optional)</span>
              <input className="field tabular-nums" type="tel" maxLength={20} disabled={busy} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
            <label className="sm:col-span-2">
              <span className="label">Address (optional)</span>
              <input className="field" maxLength={200} disabled={busy} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </label>
            {editing === 'NEW' ? (
              <label className="sm:col-span-2">
                <span className="label">Mobile number for their sign-in</span>
                <input className="field tabular-nums" type="tel" required disabled={busy} value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
              </label>
            ) : null}
          </div>

          <fieldset>
            <legend className="label">Tests this lab does</legend>
            <div className="mt-2 grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {KNOWN_TESTS.map((test) => (
                <label key={test} className="flex items-center gap-2.5 text-sm">
                  <input type="checkbox" className="size-4 accent-accent" disabled={busy} checked={form.chosen.includes(test)} onChange={() => toggle(test)} />
                  {test}
                </label>
              ))}
            </div>
            <label className="mt-4 block">
              <span className="label">Other tests, separated by commas</span>
              <input className="field" disabled={busy} value={form.other} onChange={(e) => setForm({ ...form, other: e.target.value })} />
            </label>
          </fieldset>

          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn btn-secondary h-10" disabled={busy} onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button className="btn btn-primary h-10" disabled={busy}>
              {editing === 'NEW' ? 'Add laboratory' : 'Save'}
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="btn btn-primary mt-5 h-10 px-4" onClick={() => open('NEW')}>
          Add a laboratory
        </button>
      )}

      <p aria-live="polite" className={`mt-4 text-sm empty:hidden ${note?.bad ? 'text-bad' : 'text-accent'}`}>
        {note?.text}
      </p>

      {!labs ? (
        note?.bad ? null : <Loader text="Loading laboratories…" />
      ) : !labs.length ? (
        <p className="mt-5 text-soft">No laboratories yet.</p>
      ) : (
        <ul className="panel mt-5 divide-y divide-line">
          {labs.map((lab) => (
            <li key={lab.id} className="flex min-h-16 items-start gap-4 px-5 py-4">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{lab.name}</span>
                <span className="block text-sm tabular-nums text-soft">
                  {[lab.mobile && `Sign-in ${mobile(lab.mobile)}`, lab.phone].filter(Boolean).join(' · ') || 'No contact added'}
                </span>
                <span className="mt-1 block text-sm text-soft">{lab.tests.join(', ') || 'No tests yet'}</span>
              </span>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => open(lab)}>
                Edit
              </button>
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => remove(lab)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
