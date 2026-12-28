'use client';
import { errorMessage as toErrorMessage } from '@/lib/utils/errors';

import React, { useState, useEffect, Suspense, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Phone,
  ShieldCheck,
  ArrowRight,
  Stethoscope,
  User,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
  AtSign,
  AlertCircle,
  KeyRound,
  Check,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/lib/hooks/use-auth';

interface LoginPageProps {
  defaultMode?: 'LOGIN' | 'SIGNUP';
}

function AuthContent({ defaultMode }: LoginPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const initialMode =
    defaultMode || (searchParams.get('mode') === 'signup' ? 'SIGNUP' : 'LOGIN');
  const initialRole = searchParams.get('role')?.toLowerCase() === 'doctor' ? 'DOCTOR' : 'PATIENT';

  const [authMode, setAuthMode] = useState<'LOGIN' | 'SIGNUP'>(initialMode);
  const [role, setRole] = useState<'PATIENT' | 'DOCTOR'>(initialRole);

  // Sign In State
  const [phoneNumber, setPhoneNumber] = useState(
    initialRole === 'DOCTOR' ? '+919876543210' : '+919876500001'
  );
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loginStep, setLoginStep] = useState<'PHONE' | 'OTP'>('PHONE');

  // Sign Up State
  const [fullName, setFullName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [username, setUsername] = useState('');
  const [specialization, setSpecialization] = useState('Cardiology & General Medicine');
  const [clinicAddress, setClinicAddress] = useState(
    'Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru'
  );

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    const paramRole = searchParams.get('role')?.toLowerCase();
    if (paramRole === 'doctor') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
      setRole('DOCTOR');
      setPhoneNumber('+919876543210');
    } else if (paramRole === 'patient') {
      setRole('PATIENT');
      setPhoneNumber('+919876500001');
    }

    if (searchParams.get('mode') === 'signup') {
      setAuthMode('SIGNUP');
    }
  }, [searchParams]);

  // Handle individual OTP digit change & auto-advance
  const handleOtpDigitChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);

    // Auto advance to next input
    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  // SEND OTP
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanPhone = phoneNumber.trim();
    if (!cleanPhone || cleanPhone.length < 10) {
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
        throw new Error(data.error || 'Failed to send OTP code');
      }

      setLoginStep('OTP');
      // Reset OTP digits
      setOtp(['', '', '', '', '', '']);
      setTimeout(() => otpInputRefs.current[0]?.focus(), 150);
    } catch (err: unknown) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // VERIFY OTP (SIGN IN)
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const fullCode = otp.join('');
    if (fullCode.length < 6) {
      setError('Please enter the full 6-digit verification code');
      return;
    }

    setLoading(true);
    try {
      const formattedPhone = phoneNumber.startsWith('+91')
        ? phoneNumber
        : `+91${phoneNumber.replace(/\D/g, '').slice(-10)}`;

      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: formattedPhone,
          otp: fullCode,
          role,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid verification code');

      // Update global auth hook
      login(data.user);

      // Strict role navigation: Doctor to Command Center, Patient to Bookings
      if (role === 'DOCTOR') {
        router.push('/doctor/dashboard');
      } else {
        // Crucial: Stay right on top at the hero section!
        router.push('/');
      }
    } catch (err: unknown) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // CREATE ACCOUNT (SIGN UP)
  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('Please enter your full name');
      return;
    }

    const cleanPhone = signupPhone.trim();
    if (!cleanPhone || cleanPhone.length < 10) {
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
          username: role === 'DOCTOR' ? username : undefined,
          specialization: role === 'DOCTOR' ? specialization : undefined,
          clinicAddress: role === 'DOCTOR' ? clinicAddress : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');

      // Update global auth hook
      login(data.user);

      if (role === 'DOCTOR') {
        router.push('/doctor/dashboard');
      } else {
        // Crucial: Stay right on top at the hero section!
        router.push('/');
      }
    } catch (err: unknown) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col justify-center items-center py-12 px-4 sm:px-6 relative isolate overflow-hidden bg-gradient-to-b from-[#e2ebf5] via-[#e9f0f7] to-[#edf3f8]">
      {/* Organic Living Glass Ambient Glow Auras */}
      <div className="absolute -top-32 left-1/4 w-[600px] h-[400px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.24),rgba(37,99,235,0.12),transparent_70%)] blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-10 -right-20 w-[500px] h-[400px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(52,211,153,0.20),rgba(16,185,129,0.10),transparent_65%)] blur-3xl pointer-events-none -z-10" />

      <div className="w-full max-w-md relative z-10">
        {/* Subtle Back Link */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0a0a0c] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Return to CareSync</span>
          </Link>

          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-white/80 px-2.5 py-0.5 rounded-full border border-emerald-200 shadow-2xs backdrop-blur-md">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Non-Custodial Data</span>
          </span>
        </div>

        {/* Cal.com Studio High-Polish Auth Card */}
        <div className="organic-glass-card rounded-3xl p-8 sm:p-10 border border-white/90 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.08)]">
          {/* Header Monogram & Titles */}
          <div className="text-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-[#0a0a0c] text-white flex items-center justify-center font-black text-base mx-auto mb-4 shadow-sm border border-white/40">
              CS
            </div>
            <h1 className="text-2xl font-black text-[#0f172a] tracking-tight">
              {authMode === 'LOGIN'
                ? role === 'DOCTOR'
                  ? 'Doctor Clinical Console'
                  : 'Patient Health Portal'
                : role === 'DOCTOR'
                ? 'Register Physician Practice'
                : 'Create Patient Account'}
            </h1>
            <p className="text-xs text-[#64748b] mt-1.5 leading-relaxed">
              {authMode === 'LOGIN'
                ? role === 'DOCTOR'
                  ? 'Sign in to access your consultation command center and patient queue'
                  : 'Sign in to manage appointments, video consultations, and prescriptions'
                : 'Set up your CareSync telehealth profile'}
            </p>
          </div>

          {/* Cal.com Role Switcher (Patient vs Doctor) */}
          <div className="grid grid-cols-2 gap-1.5 bg-white/70 border border-white/80 p-1.5 rounded-2xl mb-7 backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                setRole('PATIENT');
                setPhoneNumber('+919876500001');
                setError(null);
                setLoginStep('PHONE');
              }}
              className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                role === 'PATIENT'
                  ? 'bg-white text-[#0a0a0c] shadow-2xs'
                  : 'text-[#64748b] hover:text-[#0a0a0c]'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Patient</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRole('DOCTOR');
                setPhoneNumber('+919876543210');
                setError(null);
                setLoginStep('PHONE');
              }}
              className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                role === 'DOCTOR'
                  ? 'bg-white text-[#0a0a0c] shadow-2xs'
                  : 'text-[#64748b] hover:text-[#0a0a0c]'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5 text-blue-600" />
              <span>Doctor</span>
            </button>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mb-6 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-medium">{error}</span>
            </div>
          )}

          {/* SIGN IN FORM */}
          {authMode === 'LOGIN' && (
            <div>
              {loginStep === 'PHONE' ? (
                <form onSubmit={handleSendOtp} autoComplete="off" className="space-y-5">
                  <div>
                    <label
                      htmlFor="auth-phone"
                      className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-2"
                    >
                      {role === 'DOCTOR' ? 'Physician Mobile Number' : 'Patient Mobile Number'}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-xs font-bold text-[#475569]">
                        <span>+91</span>
                      </div>
                      <input
                        id="auth-phone"
                        type="tel"
                        autoComplete="off"
                        required
                        autoFocus
                        value={phoneNumber.replace(/^\+91/, '')}
                        onChange={(e) => setPhoneNumber(`+91${e.target.value.replace(/\D/g, '')}`)}
                        placeholder="98765 00001"
                        className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl pl-12 pr-4 py-3 text-sm font-bold text-[#0a0a0c] tabular-nums focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 px-4 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-transform active:scale-[0.98] shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending secure verification code…</span>
                      </>
                    ) : (
                      <>
                        <span>Continue with OTP Verification</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                /* STEP 2: HIGH-TASTE OTP DIGIT INPUTS */
                <form onSubmit={handleVerifyOtp} className="space-y-6 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between pb-1 text-xs">
                    <span className="text-[#64748b]">
                      Code sent to <strong className="text-[#0a0a0c] tabular-nums">{phoneNumber}</strong>
                    </span>
                    <span className="text-[11px] font-mono font-semibold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md border border-blue-200">
                      OTP: 123456
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-3 text-center">
                      Enter 6-Digit Code
                    </label>
                    <div className="flex items-center justify-between gap-2">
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
                          className="w-12 h-14 bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl text-center text-xl font-extrabold text-[#0a0a0c] tabular-nums focus:outline-none transition-colors shadow-2xs"
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otp.join('').length < 6}
                    className="w-full py-3.5 px-4 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-transform active:scale-[0.98] shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Verifying session…</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 text-blue-400" />
                        <span>
                          {role === 'DOCTOR' ? 'Open Doctor Command Center' : 'Open Patient Portal'}
                        </span>
                      </>
                    )}
                  </button>

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => setLoginStep('PHONE')}
                      className="text-xs font-semibold text-[#64748b] hover:text-[#0a0a0c] transition-colors cursor-pointer"
                    >
                      ← Re-enter mobile number
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* SIGN UP FORM */}
          {authMode === 'SIGNUP' && (
            <form onSubmit={handleSignup} autoComplete="off" className="space-y-4">
              <div>
                <label
                  htmlFor="signup-name"
                  className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                >
                  {role === 'DOCTOR' ? 'Doctor Full Name & Credentials *' : 'Full Name *'}
                </label>
                <input
                  id="signup-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={role === 'DOCTOR' ? 'Dr. Priya Sharma, MD' : 'Nilesh Gaur'}
                  className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-4 py-2.5 text-sm font-semibold text-[#0a0a0c] focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-phone"
                  className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                >
                  Mobile Number *
                </label>
                <input
                  id="signup-phone"
                  type="tel"
                  required
                  value={signupPhone}
                  onChange={(e) => setSignupPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-4 py-2.5 text-sm font-semibold text-[#0a0a0c] tabular-nums focus:outline-none transition-colors"
                />
              </div>

              {role === 'DOCTOR' && (
                <>
                  <div>
                    <label
                      htmlFor="signup-username"
                      className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                    >
                      Desired Clinical Handle *
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-xs font-bold text-[#64748b]">
                        <AtSign className="w-3.5 h-3.5 mr-0.5 text-blue-600" />
                      </div>
                      <input
                        id="signup-username"
                        type="text"
                        required
                        value={username}
                        onChange={(e) =>
                          setUsername(
                            e.target.value
                              .toLowerCase()
                              .replace(/^@/, '')
                              .replace(/[^a-z0-9_]/g, '')
                          )
                        }
                        placeholder="drpriyasharma"
                        className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl pl-9 pr-4 py-2.5 text-sm font-bold text-[#0a0a0c] focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-spec"
                      className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                    >
                      Specialization
                    </label>
                    <input
                      id="signup-spec"
                      type="text"
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      placeholder="Cardiology & General Medicine"
                      className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-4 py-2.5 text-sm text-[#0a0a0c] focus:outline-none transition-colors"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-transform active:scale-[0.98] shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Creating account…</span>
                  </>
                ) : (
                  <>
                    <span>{role === 'DOCTOR' ? 'Register Physician Practice' : 'Create Patient Account'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Mode Switcher Footer */}
          <div className="mt-8 pt-5 border-t border-[#f1f5f9] text-center text-xs text-[#64748b]">
            {authMode === 'LOGIN' ? (
              <div>
                <span>Need a new account? </span>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('SIGNUP');
                    setError(null);
                  }}
                  className="font-bold text-[#0a0a0c] hover:underline cursor-pointer"
                >
                  Create one now →
                </button>
              </div>
            ) : (
              <div>
                <span>Already registered? </span>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('LOGIN');
                    setError(null);
                  }}
                  className="font-bold text-[#0a0a0c] hover:underline cursor-pointer"
                >
                  Sign in here →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AuthForm({ defaultMode }: LoginPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-[75vh] flex items-center justify-center text-xs text-[#64748b]">
          <RefreshCw className="w-4 h-4 animate-spin mr-2" />
          <span>Loading secure authentication…</span>
        </div>
      }
    >
      <AuthContent defaultMode={defaultMode} />
    </Suspense>
  );
}
