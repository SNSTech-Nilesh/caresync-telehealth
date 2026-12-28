'use client';

import { useEffect, useState } from 'react';
import Dialog from '@/components/dialog';
import PhoneAuth from '@/components/phone-auth';

export default function AuthDialog() {
  const [state, setState] = useState<{ mode?: 'LOGIN' | 'SIGNUP'; notice?: string } | null>(null);

  useEffect(() => {
    const open = (e: Event) => setState((e as CustomEvent).detail ?? {});
    window.addEventListener('caresync_open_auth', open);
    return () => window.removeEventListener('caresync_open_auth', open);
  }, []);

  const cancel = () => {
    setState(null);
    window.dispatchEvent(new Event('caresync_auth_cancelled'));
  };

  if (!state) return null;
  return (
    <Dialog title={state.mode === 'SIGNUP' ? 'Create your account' : 'Sign in'} askFirst={false} onClose={cancel}>
      {state.notice ? <p className="mb-4 text-soft">{state.notice}</p> : null}
      <PhoneAuth role="PATIENT" allowSignup initialMode={state.mode} onDone={() => setState(null)} />
    </Dialog>
  );
}
