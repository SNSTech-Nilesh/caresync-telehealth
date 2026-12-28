'use client';
import { errorMessage as toErrorMessage } from '@/lib/utils/errors';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  X,
  User,
  Stethoscope,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  Lock,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { useAuth, AuthUser } from '@/lib/hooks/use-auth';

interface AuthModalProps {
  // Can be controlled or uncontrolled via events
  defaultOpen?: boolean;
}

export default function AuthModal({ defaultOpen = false }: AuthModalProps) {
  const router = useRouter();
  const { login } = useAuth();

  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [authMode, setAuthMode] = useState<'LOGIN' | 'SIGNUP'>('LOGIN');
  const [role, setRole] = useState<'PATIENT' | 'DOCTOR'>('PATIENT');

  // Sign In state
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loginStep, setLoginStep] = useState<'PHONE' | 'OTP'>('PHONE');

  // Sign Up state
  const [fullName, setFullName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [username, setUsername] = useState('');
  const [specialization, setSpecialization] = useState('Cardiology & General Medicine');
  const [clinicAddress, setClinicAddress] = useState(
    'Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru'
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookingNotice, setBookingNotice] = useState<string | null>(null);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Listen for global open requests from Header or Hero
  useEffect(() => {
    const handleOpenAuth = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: 'LOGIN' | 'SIGNUP'; role?: 'PATIENT' | 'DOCTOR'; reason?: string; prefillPhone?: string; prefillName?: string }>).detail || {};
      if (detail.mode) setAuthMode(detail.mode);
      if (detail.role) setRole(detail.role);
      if (detail.reason === 'booking') {
        setBookingNotice(
          'Sign in or create an account to confirm your consultation. All your selected options are saved.'
        );
      } else {
        setBookingNotice(null);
      }
      if (detail.prefillPhone) {
        setPhoneNumber(detail.prefillPhone);
        setSignupPhone(detail.prefillPhone);
      }
      if (detail.prefillName) {
        setFullName(detail.prefillName);
      }
      setError(null);
      setLoginStep('PHONE');
      setOtp(['', '', '', '', '', '']);
      setIsOpen(true);
    };

    window.addEventListener('caresync_open_auth', handleOpenAuth);
    return () => window.removeEventListener('caresync_open_auth', handleOpenAuth);
  }, []);

  // Handle individual OTP digit change
  const handleOtpDigitChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);

    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    setError(null);
    setLoading(false);
    setBookingNotice(null);
  };

  // SEND OTP
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanPhone = phoneNumber.trim();
    if (!cleanPhone || cleanPhone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }

    setLoading(true);
    try {
      const formattedPhone = cleanPhone.startsWith('+91')
        ? cleanPhone
        : `+91${cleanPhone.replace(/\D/g, '').slice(-10)}`;

      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: formattedPhone, role, mode: authMode }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.userNotFound) {
          setAuthMode('SIGNUP');
        } else if (data.userExists) {
          setAuthMode('LOGIN');
        }
        throw new Error(data.error || 'Failed to send OTP');
      }

      setLoginStep('OTP');
      setOtp(['', '', '', '', '', '']);
      setTimeout(() => otpInputRefs.current[0]?.focus(), 150);
    } catch (err: unknown) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // VERIFY OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const otpCode = otp.join('').trim();
    if (otpCode.length < 6) {
      setError('Please enter the complete 6-digit code');
      return;
    }

    setLoading(true);
    try {
      const cleanPhone = phoneNumber.trim();
      const formattedPhone = cleanPhone.startsWith('+91')
        ? cleanPhone
        : `+91${cleanPhone.replace(/\D/g, '').slice(-10)}`;

      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: formattedPhone,
          otp: otpCode,
          role,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid OTP code');

      // Update auth state
      login(data.user);
      handleClose();

      if (role === 'DOCTOR') {
        router.push('/doctor/dashboard');
      } else {
        const hasPendingDraft =
          typeof window !== 'undefined' && sessionStorage.getItem('caresync_booking_draft');
        if (!hasPendingDraft) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    } catch (err: unknown) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // SIGN UP
  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('Please provide your full name');
      return;
    }
    const cleanPhone = signupPhone.trim();
    if (!cleanPhone || cleanPhone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName.trim(),
          phoneNumber: cleanPhone,
          role,
          username: role === 'DOCTOR' ? username.trim() || undefined : undefined,
          specialization: role === 'DOCTOR' ? specialization : undefined,
          clinicAddress: role === 'DOCTOR' ? clinicAddress : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');

      login(data.user);
      handleClose();

      if (role === 'DOCTOR') {
        router.push('/doctor/dashboard');
      } else {
        const hasPendingDraft =
          typeof window !== 'undefined' && sessionStorage.getItem('caresync_booking_draft');
        if (!hasPendingDraft) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    } catch (err: unknown) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
    >
      {/* Background click to close */}
      <div className="absolute inset-0" onClick={handleClose} />

      {/* High-Polish Auth Modal Box */}
      <div className="relative w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 z-10 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.2)] animate-in zoom-in-95 duration-200 text-left">
        {/* Top Header Row with Close Button */}
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#e2e8f0]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-blue-600" />
            <span className="text-xs font-bold text-slate-700">
              CareSync Telehealth Auth
            </span>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pending Booking Notice */}
        {bookingNotice && (
          <div className="mb-4 p-3 rounded-2xl bg-blue-50/90 border border-blue-200/80 text-xs text-blue-900 flex items-start gap-2.5 shadow-2xs">
            <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="leading-snug">
              <span className="font-bold block text-blue-950">Almost there!</span>
              <span className="text-blue-800/90">{bookingNotice}</span>
            </div>
          </div>
        )}

        {/* Auth Mode Toggle Tabs (Sign In vs Create Account) */}
        <div className="grid grid-cols-2 gap-1 bg-[#f8fafc] border border-[#e2e8f0] p-1 rounded-2xl mb-4">
          <button
            type="button"
            onClick={() => {
              setAuthMode('LOGIN');
              setError(null);
            }}
            className={`py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              authMode === 'LOGIN'
                ? 'bg-white text-[#0a0a0c] shadow-2xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>

          <button
            type="button"
            onClick={() => {
              setAuthMode('SIGNUP');
              setError(null);
            }}
            className={`py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              authMode === 'SIGNUP'
                ? 'bg-white text-[#0a0a0c] shadow-2xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Role Switcher (Patient vs Doctor) */}
        <div className="grid grid-cols-2 gap-1.5 bg-[#f1f5f9]/70 border border-[#e2e8f0] p-1 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => {
              setRole('PATIENT');
              setError(null);
              setLoginStep('PHONE');
            }}
            className={`flex items-center justify-center gap-2 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              role === 'PATIENT'
                ? 'bg-white text-[#0a0a0c] shadow-2xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5 text-slate-700" />
            <span>Patient</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRole('DOCTOR');
              setError(null);
              setLoginStep('PHONE');
            }}
            className={`flex items-center justify-center gap-2 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              role === 'DOCTOR'
                ? 'bg-white text-[#0a0a0c] shadow-2xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5 text-blue-600" />
            <span>Doctor</span>
          </button>
        </div>

        <h3 id="auth-modal-title" className="text-xl font-black text-[#0a0a0c] tracking-tight mb-1">
          {authMode === 'LOGIN'
            ? role === 'DOCTOR'
              ? 'Doctor Clinical Console'
              : 'Patient Health Portal'
            : role === 'DOCTOR'
            ? 'Register Physician Practice'
            : 'Create Patient Account'}
        </h3>
        <p className="text-xs text-slate-500 mb-5">
          {authMode === 'LOGIN'
            ? 'Sign in with your mobile number to access appointments & consults'
            : 'Set up your verified CareSync profile in seconds'}
        </p>

        {/* Error notification */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* SIGN IN FORM */}
        {authMode === 'LOGIN' && (
          <div>
            {loginStep === 'PHONE' ? (
              <form onSubmit={handleSendOtp} autoComplete="off" className="space-y-4">
                <div>
                  <label htmlFor="auth-modal-phone" className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    {role === 'DOCTOR' ? 'Physician Mobile Number' : 'Patient Mobile Number'}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-xs font-bold text-slate-500">
                      <span>+91</span>
                    </div>
                    <input
                      id="auth-modal-phone"
                      type="tel"
                      autoComplete="off"
                      required
                      autoFocus
                      value={phoneNumber.replace(/^\+91/, '')}
                      onChange={(e) => setPhoneNumber(`+91${e.target.value.replace(/\D/g, '')}`)}
                      placeholder="98765 00001"
                      className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#00f0ff] focus:bg-white rounded-xl pl-12 pr-4 py-2.5 text-sm font-bold text-[#0a0a0c] tabular-nums focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-transform active:scale-[0.98] shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending verification code…</span>
                    </>
                  ) : (
                    <>
                      <span>Continue with OTP Verification</span>
                      <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <div className="flex items-center justify-between pb-1 text-xs">
                  <span className="text-slate-500">
                    Code sent to <strong className="text-[#0a0a0c] tabular-nums">{phoneNumber}</strong>
                  </span>
                  <span className="font-mono text-[10px] font-bold text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                    OTP: 123456
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 text-center">
                    Enter 6-Digit Code
                  </label>
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                    {otp.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        className="w-11 sm:w-12 h-13 sm:h-14 bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#00f0ff] focus:bg-white rounded-xl text-center text-xl font-black text-[#0a0a0c] tabular-nums focus:outline-none transition-colors shadow-2xs"
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || otp.join('').length < 6}
                  className="w-full py-3 px-4 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-transform active:scale-[0.98] shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Verifying session…</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{role === 'DOCTOR' ? 'Open Doctor Command Center' : 'Access Patient Portal'}</span>
                    </>
                  )}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setLoginStep('PHONE')}
                    className="text-xs font-semibold text-slate-500 hover:text-[#0a0a0c] cursor-pointer"
                  >
                    ← Change mobile number
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* SIGN UP FORM */}
        {authMode === 'SIGNUP' && (
          <form onSubmit={handleSignup} autoComplete="off" className="space-y-3.5">
            <div>
              <label htmlFor="auth-modal-signup-name" className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                {role === 'DOCTOR' ? 'Physician Full Name & Title *' : 'Full Name *'}
              </label>
              <input
                id="auth-modal-signup-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={role === 'DOCTOR' ? 'Dr. Priya Sharma, MD' : 'Nilesh Gaur'}
                className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#00f0ff] focus:bg-white rounded-xl px-3.5 py-2 text-sm font-semibold text-[#0a0a0c] focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label htmlFor="auth-modal-signup-phone" className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Mobile Number *
              </label>
              <input
                id="auth-modal-signup-phone"
                type="tel"
                required
                value={signupPhone}
                onChange={(e) => setSignupPhone(e.target.value)}
                placeholder="+91 98765 00001"
                className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#00f0ff] focus:bg-white rounded-xl px-3.5 py-2 text-sm font-semibold text-[#0a0a0c] tabular-nums focus:outline-none transition-colors"
              />
            </div>

            {role === 'DOCTOR' && (
              <>
                <div>
                  <label htmlFor="auth-modal-handle" className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Booking Handle / Username
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-xs font-mono font-bold text-slate-400">
                      @
                    </span>
                    <input
                      id="auth-modal-handle"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="drpriyasharma"
                      className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#00f0ff] focus:bg-white rounded-xl pl-8 pr-3.5 py-2 text-sm font-mono text-[#0a0a0c] focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-modal-spec" className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Specialization
                  </label>
                  <input
                    id="auth-modal-spec"
                    type="text"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    placeholder="Cardiology & General Medicine"
                    className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#00f0ff] focus:bg-white rounded-xl px-3.5 py-2 text-sm text-[#0a0a0c] focus:outline-none transition-colors"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-transform active:scale-[0.98] shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Registering account…</span>
                </>
              ) : (
                <>
                  <span>{role === 'DOCTOR' ? 'Register Physician Practice' : 'Create Patient Account'}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
