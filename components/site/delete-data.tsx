'use client';

import { useState } from 'react';
import Dialog from '@/components/dialog';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/hooks/use-auth';

/** Deletes the patient's account and data. The confirmation is our own dialog, not a browser prompt. */
export default function DeleteData() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { logout } = useAuth();

  const close = () => {
    if (busy) return;
    setOpen(false);
    setTyped('');
    setError(null);
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/api/account', { method: 'DELETE' });
      logout();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="text-sm text-bad hover:underline" onClick={() => setOpen(true)}>
        Delete my account and data
      </button>
      {open ? (
        <Dialog title="Delete your account and data" onClose={close} askFirst={false}>
          <div className="space-y-4">
            <p className="text-soft">
              This removes your sign-in and everything CareSync holds about you: your visits, prescriptions and payment records. Your account and data will be deleted within 2 working days.
            </p>
            <label className="block">
              <span className="mb-2 block text-sm text-soft">Type DELETE to confirm</span>
              <input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
            </label>
            {error ? <p className="text-bad">{error}</p> : null}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>
                Keep my account
              </button>
              <button type="button" className="btn bg-bad text-white hover:bg-bad/90" onClick={remove} disabled={typed !== 'DELETE' || busy}>
                {busy ? 'Deleting…' : 'Delete my data'}
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
