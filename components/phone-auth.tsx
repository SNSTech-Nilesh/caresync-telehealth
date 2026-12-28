'use client';

import { useEffect, useState } from 'react';
import { useAuth, type AuthUser } from '@/lib/hooks/use-auth';
import { toIndianE164 } from '@/lib/auth/phone';

// Firebase is large, so it loads with the sign-in form and not with every page.
const phoneCode = () => import('@/lib/auth/phone-code');

interface Props {
  role: AuthUser['role'];
  /** Only patients can create an account; staff accounts are made by the clinic. */
  allowSignup?: boolean;
  initialMode?: 'LOGIN' | 'SIGNUP';
  onDone?: (user: AuthUser) => void;
}

/** Mobile number, then the SMS code. Used by patients, the doctor and reception. */
export default function PhoneAuth({ role, allowSignup = false, initialMode = 'LOGIN', onDone }: Props) {
  const { login } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [step, setStep] = useState<'PHONE' | 'CODE'>('PHONE');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kept when a verified number turns out to have no account, so the person is not sent a second SMS.
  const [token, setToken] = useState<string | null>(null);
  const signup = mode === 'SIGNUP';

  // Gets the bot check ready while the number is being typed, so the code is sent as soon as they ask.
  useEffect(() => {
    phoneCode()
      .then((m) => m.preparePhoneCode())
      .catch(() => {}); // sending tries again and shows any error
  }, []);

  const finish = async (idToken: string, asSignup: boolean) => {
    const res = await fetch(asSignup ? '/api/auth/signup' : '/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(asSignup ? { name: name.trim(), role } : { role }),
    });
    const data = await res.json();
    if (data.registrationRequired && allowSignup) {
      setToken(idToken);
      setMode('SIGNUP');
      setStep('PHONE');
      return;
    }
    if (!res.ok) {
      throw new Error(data.registrationRequired ? 'This number has no staff account. The doctor can add it under Staff in the doctor portal.' : data.error || 'Sign in failed.');
    }
    login(data.user);
    onDone?.(data.user);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { sendPhoneCode, confirmPhoneCode } = await phoneCode();
      if (token) {
        await finish(token, true);
      } else if (step === 'PHONE') {
        const e164 = toIndianE164(phone);
        if (!e164) throw new Error('Enter a valid 10-digit mobile number.');
        await sendPhoneCode(e164);
        setCode('');
        setStep('CODE');
      } else {
        await finish(await confirmPhoneCode(code), signup);
      }
    } catch (err) {
      setError(await phoneCode().then((m) => m.authErrorMessage(err), () => 'No connection. Check your internet and try again.'));
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    void phoneCode().then((m) => {
      m.cancelPhoneCode();
      return m.preparePhoneCode();
    }).catch(() => {});
    if (token) setMode(initialMode);
    setToken(null);
    setStep('PHONE');
    setError(null);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {step === 'PHONE' ? (
        <>
          {token ? <p className="text-sm text-soft">Your number is confirmed. Add your name to finish creating your account.</p> : null}
          {signup ? (
            <div>
              <label className="label" htmlFor="auth-name">
                Full name
              </label>
              <input id="auth-name" className="field field-lg" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          ) : null}
          {token ? null : (
            <div>
              <label className="label" htmlFor="auth-phone">
                Mobile number
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-3 flex items-center text-muted">+91</span>
                <input
                  id="auth-phone"
                  className="field field-lg pl-12 tabular-nums"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>
          )}
        </>
      ) : (
        <div>
          <label className="label" htmlFor="auth-code">
            Code sent to {toIndianE164(phone)}
          </label>
          <input
            id="auth-code"
            className="field text-lg tabular-nums tracking-[0.3em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
            minLength={6}
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </div>
      )}

      {error ? (
        <p role="alert" className="rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
          {error}
        </p>
      ) : null}

      <button className="btn btn-primary btn-lg w-full" disabled={busy}>
        {busy ? 'Please wait…' : token ? 'Create account' : step === 'PHONE' ? 'Send code' : signup ? 'Create account' : 'Sign in'}
      </button>

      {step === 'CODE' || token ? (
        <button type="button" className="btn btn-quiet w-full" disabled={busy} onClick={restart}>
          Use a different number
        </button>
      ) : allowSignup ? (
        <p className="text-center text-sm text-soft">
          {signup ? 'Already registered?' : 'First visit?'}{' '}
          <button
            type="button"
            disabled={busy}
            className="cursor-pointer font-medium text-accent underline-offset-4 hover:underline"
            onClick={() => {
              setMode(signup ? 'LOGIN' : 'SIGNUP');
              setError(null);
            }}
          >
            {signup ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      ) : null}
    </form>
  );
}
