'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Stethoscope,
  Calendar,
  Video,
  Building2,
  Clock,
  Sparkles,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  User,
  Phone,
  ArrowRight,
  TrendingUp,
  Activity,
  AlertCircle,
  Radio,
  Volume2,
  Check,
  Mic,
  FileText,
} from 'lucide-react';
import AudioWaveVisualizer from '@/components/audio-wave-visualizer';
import AnimatedCounter from '@/components/animated-counter';
import WhatsAppHeroSimulator from '@/components/whatsapp-hero-simulator';

interface HeroProductStageProps {
  onBookingSuccess?: () => void;
  doctorSlots?: Array<{ time: string; available: boolean; isoString: string }>;
}

export default function HeroProductStage({
  onBookingSuccess,
}: HeroProductStageProps) {
  const [activeTab, setActiveTab] = useState<'doctor' | 'booking' | 'maya'>('doctor');

  // Simulated live doctor telemetry
  const [doctorOnlineActive, setDoctorOnlineActive] = useState(true);
  const [doctorClinicActive, setDoctorClinicActive] = useState(true);
  const [scribeActive, setScribeActive] = useState(true);

  // Quick slot selector state for preview
  const [previewSelectedSlot, setPreviewSelectedSlot] = useState('10:20 AM');
  const [previewType, setPreviewType] = useState<'ONLINE' | 'OFFLINE'>('ONLINE');
  const [previewConfirmed, setPreviewConfirmed] = useState(false);

  return (
    <div className="w-full bg-white rounded-3xl border border-[#e2e8f0] shadow-linear-card overflow-hidden transition-all duration-300 hover:border-[#cbd5e1]">
      {/* Top Interactive Mode Switcher - Cal.com Pill Group */}
      <div className="bg-[#f8fafc] border-b border-[#e2e8f0] p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <span className="text-xs font-bold text-[#0a0a0c] uppercase tracking-wider">
            Live Interactive Simulator
          </span>
          <span className="text-[11px] text-[#64748b] hidden md:inline">
            • Switch views to test what doctors and patients experience
          </span>
        </div>

        {/* 3-Tab Pill Control */}
        <div className="flex items-center bg-white border border-[#e2e8f0] rounded-xl p-1 shadow-2xs w-full sm:w-auto relative">
          <button
            type="button"
            onClick={() => setActiveTab('doctor')}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer button-bounce ${
              activeTab === 'doctor'
                ? 'bg-[#0a0a0c] text-white shadow-2xs scale-[1.02]'
                : 'text-[#64748b] hover:text-[#0a0a0c] hover:bg-[#f8fafc]'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Doctor Terminal</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('booking')}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer button-bounce ${
              activeTab === 'booking'
                ? 'bg-[#0a0a0c] text-white shadow-2xs scale-[1.02]'
                : 'text-[#64748b] hover:text-[#0a0a0c] hover:bg-[#f8fafc]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cal.com Picker</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('maya')}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer button-bounce ${
              activeTab === 'maya'
                ? 'bg-[#0a0a0c] text-white shadow-2xs scale-[1.02]'
                : 'text-[#64748b] hover:text-[#0a0a0c] hover:bg-[#f8fafc]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            <span>Maya AI Voice</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: Doctor Command Center Terminal (Linear & Stripe SaaS Style) */}
      {activeTab === 'doctor' && (
        <div className="p-6 sm:p-8 space-y-6 bg-white animate-in fade-in slide-in-from-bottom-2 duration-300">
          {/* Top Status & Live Controls */}
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-[#e2e8f0]">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-beacon"></span>
                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  Doctor Live Status: Active
                </span>
                <span className="text-xs text-[#64748b]">Dr. Priya Sharma, MD</span>
              </div>
              <h3 className="text-lg font-bold text-[#0a0a0c] tracking-tight mt-1.5">
                Doctor Triage & Consultation Telemetry
              </h3>
              <p className="text-xs text-[#64748b]">
                Real-time queue synchronized with Maya AI WhatsApp triage and Google Meet room generator.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDoctorOnlineActive(!doctorOnlineActive)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-150 cursor-pointer button-bounce ${
                  doctorOnlineActive
                    ? 'bg-[#0a0a0c] text-white border-[#0a0a0c] shadow-2xs'
                    : 'bg-white text-[#64748b] border-[#e2e8f0] hover:bg-[#f8fafc]'
                }`}
              >
                Online Video: {doctorOnlineActive ? 'ACTIVE' : 'PAUSED'}
              </button>

              <button
                type="button"
                onClick={() => setDoctorClinicActive(!doctorClinicActive)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-150 cursor-pointer button-bounce ${
                  doctorClinicActive
                    ? 'bg-[#0a0a0c] text-white border-[#0a0a0c] shadow-2xs'
                    : 'bg-white text-[#64748b] border-[#e2e8f0] hover:bg-[#f8fafc]'
                }`}
              >
                In-Clinic: {doctorClinicActive ? 'ACTIVE' : 'PAUSED'}
              </button>

              <Link
                href="/doctor/dashboard"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f8fafc] hover:bg-[#e2e8f0] border border-[#e2e8f0] text-xs font-semibold text-[#0a0a0c] transition-colors button-bounce"
              >
                <span>Full Portal</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Quick Metrics Bar with Smooth Animated Counters & Subtle Lift */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] interactive-card">
              <span className="text-[#64748b] block text-[11px] font-semibold uppercase">
                Appointments Today
              </span>
              <span className="text-xl font-bold text-[#0a0a0c] tabular-nums mt-0.5 block">
                <AnimatedCounter value={9} /> Patients
              </span>
              <span className="text-[10px] text-emerald-700 font-medium">3 Completed • 6 Upcoming</span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] interactive-card">
              <span className="text-[#64748b] block text-[11px] font-semibold uppercase">
                Google Meet Video
              </span>
              <span className="text-xl font-bold text-[#0a0a0c] tabular-nums mt-0.5 block">
                <AnimatedCounter value={6} /> Online
              </span>
              <span className="text-[10px] text-[#64748b]">Auto-generated encrypted rooms</span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] interactive-card">
              <span className="text-[#64748b] block text-[11px] font-semibold uppercase">
                Indiranagar Clinic
              </span>
              <span className="text-xl font-bold text-[#0a0a0c] tabular-nums mt-0.5 block">
                <AnimatedCounter value={3} /> In-Clinic
              </span>
              <span className="text-[10px] text-[#64748b]">Suite 204, 100ft Road</span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] interactive-card">
              <span className="text-[#64748b] block text-[11px] font-semibold uppercase">
                Estimated Day Fees
              </span>
              <span className="text-xl font-bold text-[#0a0a0c] tabular-nums mt-0.5 block">
                <AnimatedCounter value={4500} prefix="₹" />
              </span>
              <span className="text-[10px] text-emerald-700 font-medium">₹500 / 20 mins consult</span>
            </div>
          </div>

          {/* Real-time AI Medical Scribe Streaming Telemetry */}
          <div className="p-3.5 rounded-xl bg-[#0a0a0c] text-white border border-[#1e293b] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-950/80 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <Mic className="w-4 h-4 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white tracking-tight">AI Clinical Scribe (Real-time Stream)</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    LIVE AUDIO
                  </span>
                </div>
                <p className="text-[11px] text-[#94a3b8] mt-0.5">
                  Transcribing Google Meet audio stream • Generating structured SOAP notes & prescription
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
              <AudioWaveVisualizer active={scribeActive} barCount={9} color="bg-emerald-400" size="sm" />
              <button
                type="button"
                onClick={() => setScribeActive(!scribeActive)}
                className="px-2.5 py-1 rounded bg-[#1e293b] hover:bg-[#334155] text-[11px] text-[#f8fafc] font-medium transition-colors cursor-pointer"
              >
                {scribeActive ? 'Pause Scribe' : 'Resume'}
              </button>
            </div>
          </div>

          {/* Real-Time Patient Intake Queue Preview */}
          <div className="rounded-xl border border-[#e2e8f0] overflow-hidden">
            <div className="bg-[#f8fafc] px-4 py-2.5 border-b border-[#e2e8f0] flex items-center justify-between text-xs font-semibold text-[#0a0a0c]">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Next Upcoming Consultations</span>
              </span>
              <span className="text-[#64748b] text-[11px]">Auto-refreshed via WhatsApp AI</span>
            </div>

            <div className="divide-y divide-[#e2e8f0] text-xs">
              {/* Row 1: High Priority Triage */}
              <div className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:bg-[#f8fafc] transition-colors group">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#0a0a0c] text-sm group-hover:text-emerald-700 transition-colors">
                      Nilesh Gaur
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      ONLINE VIDEO
                    </span>
                    <span className="text-[#64748b] tabular-nums font-semibold">10:20 AM (20 mins)</span>
                  </div>
                  <p className="text-xs text-[#475569]">
                    <strong className="text-[#0a0a0c]">AI Triage: </strong>
                    Blood pressure checkup, mild headache for 2 days. Blood pressure 145/90 reported.
                  </p>
                  <span className="text-[11px] text-[#64748b] tabular-nums">
                    Patient Phone: +91 98765 00001 • Fast2SMS Confirmed
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href="https://meet.google.com/new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-transform active:scale-95 shadow-2xs"
                  >
                    <Video className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Launch Google Meet</span>
                    <ExternalLink className="w-3 h-3 opacity-80" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Row 2: In-Clinic Patient */}
              <div className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:bg-[#f8fafc] transition-colors">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#0a0a0c] text-sm">Ananya Sen</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-neutral-100 text-neutral-800 border border-neutral-300">
                      IN-CLINIC VISIT
                    </span>
                    <span className="text-[#64748b] tabular-nums font-semibold">11:00 AM (20 mins)</span>
                  </div>
                  <p className="text-xs text-[#475569]">
                    <strong className="text-[#0a0a0c]">AI Triage: </strong>
                    Follow-up ECG review and seasonal prescription renewal.
                  </p>
                  <span className="text-[11px] text-[#64748b] tabular-nums">
                    Patient Phone: +91 98765 44210 • Indiranagar Hub
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#f8fafc] text-[#0a0a0c] border border-[#e2e8f0]">
                    In Reception Waiting
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: Cal.com Patient Booking Widget */}
      {activeTab === 'booking' && (
        <div className="p-6 sm:p-8 space-y-6 bg-white animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-5 border-b border-[#e2e8f0]">
            <div>
              <span className="text-xs font-semibold text-[#64748b] uppercase tracking-wider block">
                Cal.com Scheduling Architecture
              </span>
              <h3 className="text-lg font-bold text-[#0a0a0c] tracking-tight">
                Direct Appointment Slot Selector
              </h3>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
              ₹500 / Consultation • Instant Google Meet
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Mode & Date */}
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-2">
                  Consultation Mode
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewType('ONLINE')}
                    className={`p-2.5 rounded-lg border text-center transition-all duration-150 cursor-pointer button-bounce ${
                      previewType === 'ONLINE'
                        ? 'border-[#0a0a0c] bg-[#f8fafc] font-bold ring-1 ring-[#0a0a0c] shadow-2xs'
                        : 'border-[#e2e8f0] hover:bg-[#f8fafc]'
                    }`}
                  >
                    Online Video
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewType('OFFLINE')}
                    className={`p-2.5 rounded-lg border text-center transition-all duration-150 cursor-pointer button-bounce ${
                      previewType === 'OFFLINE'
                        ? 'border-[#0a0a0c] bg-[#f8fafc] font-bold ring-1 ring-[#0a0a0c] shadow-2xs'
                        : 'border-[#e2e8f0] hover:bg-[#f8fafc]'
                    }`}
                  >
                    In-Clinic Visit
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-2">
                  Select Day
                </label>
                <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                  <div className="p-2 rounded-lg bg-[#0a0a0c] text-white shadow-2xs">
                    <span className="block text-[10px] opacity-80 uppercase">Today</span>
                    <span className="text-sm font-bold block tabular-nums">02</span>
                  </div>
                  <div className="p-2 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#0a0a0c] hover:bg-[#f1f5f9] transition-colors cursor-pointer">
                    <span className="block text-[10px] text-[#64748b] uppercase">Tomorrow</span>
                    <span className="text-sm font-bold block tabular-nums">03</span>
                  </div>
                  <div className="p-2 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#0a0a0c] hover:bg-[#f1f5f9] transition-colors cursor-pointer">
                    <span className="block text-[10px] text-[#64748b] uppercase">Wed</span>
                    <span className="text-sm font-bold block tabular-nums">04</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Time Slots Matrix with Tactile Button Bounce */}
            <div className="md:col-span-2 space-y-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                Available 20-Min Time Slots
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 text-xs">
                {['09:00 AM', '09:40 AM', '10:20 AM', '11:00 AM', '02:00 PM', '02:40 PM', '03:20 PM', '04:00 PM'].map(
                  (slotTime) => {
                    const isSelected = previewSelectedSlot === slotTime;
                    return (
                      <button
                        key={slotTime}
                        type="button"
                        onClick={() => {
                          setPreviewSelectedSlot(slotTime);
                          setPreviewConfirmed(false);
                        }}
                        className={`py-2 px-2 rounded-lg border text-center transition-all duration-150 tabular-nums cursor-pointer button-bounce ${
                          isSelected
                            ? 'bg-[#0a0a0c] border-[#0a0a0c] text-white font-bold shadow-2xs scale-[1.03]'
                            : 'bg-white border-[#e2e8f0] hover:bg-[#f8fafc] hover:border-slate-300 text-[#0a0a0c]'
                        }`}
                      >
                        <span className="flex items-center justify-center gap-1">
                          {isSelected && <Check className="w-3 h-3 text-emerald-400 animate-pop-in" aria-hidden="true" />}
                          <span>{slotTime}</span>
                        </span>
                      </button>
                    );
                  }
                )}
              </div>

              <div className="mt-4 p-4 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs transition-all">
                <div>
                  <span className="font-semibold text-[#0a0a0c]">Selected: {previewSelectedSlot}</span>
                  <span className="text-[#64748b] block">Mode: {previewType === 'ONLINE' ? 'Google Meet Video' : 'Indiranagar Hub'}</span>
                </div>
                <a
                  href="#book-slots"
                  className="px-4 py-2 rounded-lg bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-semibold text-xs transition-transform active:scale-95 shadow-2xs"
                >
                  Finalize Patient Booking →
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: Maya WhatsApp & Voice AI Terminal */}
      {activeTab === 'maya' && (
        <div className="p-4 sm:p-6 bg-[#f8fafc] animate-in fade-in slide-in-from-bottom-2 duration-300">
          <WhatsAppHeroSimulator onBookingSuccess={onBookingSuccess} />
        </div>
      )}
    </div>
  );
}
