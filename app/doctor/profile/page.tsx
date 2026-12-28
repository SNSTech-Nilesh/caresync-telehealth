'use client';
import { errorMessage as toErrorMessage } from '@/lib/utils/errors';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Stethoscope,
  AtSign,
  CheckCircle2,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  LayoutDashboard,
  ShieldCheck,
  Building2,
  Calendar,
  Clock,
  Video,
  Award,
  AlertCircle,
  Save,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/lib/hooks/use-auth';

interface DoctorProfileData {
  id: string;
  userId: string;
  fullName: string;
  username: string;
  specialization: string;
  bio: string;
  consultationFee: number;
  slotDurationMinutes: number;
  clinicAddress: string;
  isOnlineEnabled: boolean;
  isOfflineEnabled: boolean;
  phoneNumber: string;
}

export default function DoctorProfilePage() {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Form State
  const [profileId, setProfileId] = useState('');
  const [username, setUsername] = useState('drpriyasharma');
  const [fullName, setFullName] = useState('Dr. Priya Sharma, MD');
  const [specialization, setSpecialization] = useState('Cardiology & General Medicine');
  const [bio, setBio] = useState(
    'Senior Consultant with 12+ years experience in preventive cardiology, hypertension, and patient-first telemedicine.'
  );
  const [consultationFee, setConsultationFee] = useState(500);
  const [clinicAddress, setClinicAddress] = useState(
    'Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru'
  );
  const [isOnlineEnabled, setIsOnlineEnabled] = useState(true);
  const [isOfflineEnabled, setIsOfflineEnabled] = useState(true);
  const [phoneNumber, setPhoneNumber] = useState('+919876543210');

  // Fetch current profile from backend
  const fetchProfile = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/doctor/profile');
      const data = await res.json();
      if (data.profile) {
        setProfileId(data.profile.id);
        setUsername(data.profile.username || 'drpriyasharma');
        setFullName(data.profile.fullName || 'Dr. Priya Sharma, MD');
        setSpecialization(data.profile.specialization || 'Cardiology & General Medicine');
        setBio(data.profile.bio || '');
        setConsultationFee(data.profile.consultationFee || 500);
        setClinicAddress(
          data.profile.clinicAddress ||
            'Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru'
        );
        setIsOnlineEnabled(Boolean(data.profile.isOnlineEnabled));
        setIsOfflineEnabled(Boolean(data.profile.isOfflineEnabled));
        setPhoneNumber(data.profile.phoneNumber || '+919876543210');
      }
    } catch (err) {
      console.error('Failed to load doctor profile:', err);
      setErrorMessage('Could not load profile details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
    fetchProfile();
  }, []);

  // Save profile and update username
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    const cleanUsername = username
      .toLowerCase()
      .replace(/^@/, '')
      .replace(/[^a-z0-9_]/g, '');

    if (cleanUsername.length < 3) {
      setErrorMessage('Username must be at least 3 alphanumeric characters');
      setSaving(false);
      return;
    }

    try {
      const res = await fetch('/api/doctor/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: profileId,
          username: cleanUsername,
          fullName: fullName.trim(),
          specialization: specialization.trim(),
          bio: bio.trim(),
          consultationFee: Number(consultationFee),
          clinicAddress: clinicAddress.trim(),
          isOnlineEnabled,
          isOfflineEnabled,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save changes');

      setUsername(cleanUsername);
      setSuccessMessage('Doctor profile & username updated successfully!');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: unknown) {
      setErrorMessage(toErrorMessage(err, 'Failed to save profile'));
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://caresync.health';
    const link = `${origin}/@${username}`;
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-xs text-[#64748b]">
        <RefreshCw className="w-5 h-5 animate-spin mb-2 text-[#0a0a0c]" />
        <span>Loading physician settings…</span>
      </div>
    );
  }

  return (
    <div className="bg-[#f8fafc] min-h-screen py-10">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Breadcrumb & Quick Nav */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#64748b] mb-1">
              <Link href="/doctor/dashboard" className="hover:text-[#0a0a0c] transition-colors">
                Doctor Portal
              </Link>
              <span>/</span>
              <span className="text-[#0a0a0c]">Profile & Username</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0a0a0c] tracking-tight">
              Physician Profile Settings
            </h1>
            <p className="text-xs text-[#64748b] mt-0.5">
              Configure your public teleconsultation link, credentials, and practice availability.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-xs font-semibold text-[#0a0a0c] border border-[#e2e8f0] shadow-2xs transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#64748b]" />
              <span>Preview Public View</span>
            </Link>

            <Link
              href="/doctor/dashboard"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-xs font-semibold text-white shadow-xs transition-colors"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-blue-400" />
              <span>Command Center</span>
            </Link>
          </div>
        </div>

        {/* Feedback Banners */}
        {successMessage && (
          <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold flex items-center justify-between shadow-2xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-700 hover:text-emerald-900 text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 font-semibold flex items-center justify-between shadow-2xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-rose-700 hover:text-rose-900 text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-6">
          {/* SECTION 1: USERNAME & CAL.COM BOOKING LINK (HERO FEATURE) */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e2e8f0] shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center font-bold">
                  <AtSign className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0a0a0c]">
                    Personalized Doctor Username
                  </h2>
                  <p className="text-xs text-[#64748b]">
                    Your branded booking handle used by Maya AI and direct patient links.
                  </p>
                </div>
              </div>

              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                Cal.com Handle
              </span>
            </div>

            <div>
              <label
                htmlFor="doctor-username"
                className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
              >
                Clinic Username Handle *
              </label>
              <div className="flex flex-col sm:flex-row items-stretch gap-2.5">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-xs font-bold text-[#64748b]">
                    <span>caresync.health/@</span>
                  </div>
                  <input
                    id="doctor-username"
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
                    className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl pl-34 sm:pl-36 pr-3.5 py-2.5 text-sm font-bold text-[#0a0a0c] focus:outline-none transition-colors"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-[#f8fafc] border border-[#cbd5e1] text-xs font-semibold text-[#0a0a0c] transition-colors shadow-2xs cursor-pointer active:scale-95"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700 font-bold">Link Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#64748b]" />
                      <span>Copy Booking Link</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-[11px] text-[#64748b] mt-2 flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>
                  Share this link on your WhatsApp business card or prescription footer for instant 1-tap bookings.
                </span>
              </p>
            </div>
          </div>

          {/* SECTION 2: PROFESSIONAL CREDENTIALS & PRACTICE */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e2e8f0] shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#f1f5f9]">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0a0a0c]">
                  Clinical Credentials & Information
                </h2>
                <p className="text-xs text-[#64748b]">
                  Shown to patients on Google Meet and appointment confirmations.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="doctor-fullname"
                  className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                >
                  Full Physician Name *
                </label>
                <input
                  id="doctor-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Dr. Priya Sharma, MD"
                  className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#0a0a0c] focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="doctor-phone"
                  className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                >
                  Registered Doctor Phone *
                </label>
                <input
                  id="doctor-phone"
                  type="tel"
                  disabled
                  value={phoneNumber}
                  className="w-full bg-slate-100/70 border border-[#e2e8f0] rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#64748b] tabular-nums cursor-not-allowed"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="doctor-specialization"
                  className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                >
                  Medical Specialization & Degrees *
                </label>
                <input
                  id="doctor-specialization"
                  type="text"
                  required
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="e.g. MBBS, MD (Preventive Cardiology & Internal Medicine)"
                  className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#0a0a0c] focus:outline-none transition-colors"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="doctor-bio"
                  className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                >
                  Clinical Bio & Introduction
                </label>
                <textarea
                  id="doctor-bio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Describe your medical experience, languages spoken, and clinical approach…"
                  className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl p-3.5 text-sm text-[#0a0a0c] focus:outline-none transition-colors"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="doctor-address"
                  className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                >
                  Clinic Physical Address (For In-Person Visits)
                </label>
                <input
                  id="doctor-address"
                  type="text"
                  value={clinicAddress}
                  onChange={(e) => setClinicAddress(e.target.value)}
                  placeholder="Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru"
                  className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#0a0a0c] focus:outline-none transition-colors"
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: CONSULTATION FEES & TELEHEALTH MODES */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e2e8f0] shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#f1f5f9]">
              <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 border border-purple-200 flex items-center justify-center">
                <Stethoscope className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0a0a0c]">
                  Consultation Pricing & Availability
                </h2>
                <p className="text-xs text-[#64748b]">
                  Control fees and supported telehealth consultation channels.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="doctor-fee"
                  className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                >
                  Consultation Fee (INR ₹)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-xs font-bold text-[#64748b]">
                    <span>₹</span>
                  </div>
                  <input
                    id="doctor-fee"
                    type="number"
                    min={0}
                    step={50}
                    value={consultationFee}
                    onChange={(e) => setConsultationFee(Number(e.target.value))}
                    className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl pl-8 pr-3.5 py-2.5 text-sm font-bold text-[#0a0a0c] tabular-nums focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#64748b] mb-1.5">
                  Slot Duration (Cal.com System)
                </label>
                <div className="py-2.5 px-3.5 bg-slate-100/70 border border-[#e2e8f0] rounded-xl text-sm font-semibold text-[#64748b] flex items-center justify-between">
                  <span>20 Minutes</span>
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Fixed</span>
                </div>
              </div>
            </div>

            {/* Telehealth Mode Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <label className="flex items-center justify-between p-3.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] cursor-pointer hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-2.5">
                  <Video className="w-4 h-4 text-emerald-600" />
                  <div>
                    <span className="block text-xs font-bold text-[#0a0a0c]">Google Meet Video</span>
                    <span className="block text-[10px] text-[#64748b]">Encrypted teleconsultations</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isOnlineEnabled}
                  onChange={(e) => setIsOnlineEnabled(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] cursor-pointer hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <div>
                    <span className="block text-xs font-bold text-[#0a0a0c]">In-Clinic Visits</span>
                    <span className="block text-[10px] text-[#64748b]">Physical clinic consults</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isOfflineEnabled}
                  onChange={(e) => setIsOfflineEnabled(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
              </label>
            </div>
          </div>

          {/* BOTTOM FLOATING SAVE ACTION BAR */}
          <div className="sticky bottom-4 z-20 bg-white/95 backdrop-blur-md border border-[#cbd5e1] rounded-2xl p-4 shadow-lg flex items-center justify-between gap-4">
            <span className="text-xs text-[#64748b] hidden sm:block">
              All modifications synchronize live with Maya AI and Google Calendar.
            </span>

            <button
              type="submit"
              disabled={saving}
              className="ml-auto inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-transform active:scale-95 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-blue-400" />
                  <span>Saving Profile…</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 text-emerald-400" />
                  <span>Save Profile & Username</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
