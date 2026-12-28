'use client';
import type { ConfirmedBooking, DoctorProfileView } from '@/lib/types/booking';
import { errorMessage as toErrorMessage } from '@/lib/utils/errors';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Clock,
  Video,
  Building2,
  CheckCircle2,
  Sparkles,
  Phone,
  User,
  FileText,
  ExternalLink,
  MapPin,
  Star,
  Award,
  ShieldCheck,
  Stethoscope,
  CalendarPlus,
  RefreshCw,
  AlertCircle,
  XCircle,
  ArrowRight,
  TrendingUp,
  Activity,
  Layers,
  Check,
  LogIn,
} from 'lucide-react';
import RotatingHeroHeadline from '@/components/rotating-headline';
import WhatsAppPromptHero from '@/components/whatsapp-prompt-hero';
import AnimatedCounter from '@/components/animated-counter';
import WaterZoomBackground from '@/components/water-zoom-background';
import { generateGoogleCalendarUrl } from '@/lib/services/calendar-url';
import { useAuth, openAuthModal } from '@/lib/hooks/use-auth';

const BOOKING_DRAFT_KEY = 'caresync_booking_draft';

interface BookingDraft {
  appointmentType: 'ONLINE' | 'OFFLINE';
  selectedDate: string;
  selectedSlotIso: string | null;
  selectedSlotTime: string | null;
  patientName: string;
  patientPhone: string;
  symptoms: string;
  autoSubmitAfterAuth?: boolean;
}

interface TimeSlot {
  time: string;
  isoString: string;
  available: boolean;
}

interface DateOption {
  dateStr: string;
  dayName: string;
  dayNumber: number;
  month: string;
}

interface AppointmentItem {
  id: string;
  bookingCode?: string | null;
  bookedForName?: string | null;
  relation?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  appointmentType: 'ONLINE' | 'OFFLINE';
  scheduledAt: string;
  durationMinutes: number;
  status: string;
  tokenNumber?: number | null;
  patientsAhead?: number;
  meetLink: string | null;
  chiefComplaint: string | null;
  doctorNotes?: string | null;
  bloodPressure?: string | null;
  heartRate?: string | null;
  oxygenSaturation?: string | null;
  bodyTemperature?: string | null;
  respiratoryRate?: string | null;
  height?: string | null;
  weight?: string | null;
  patient: {
    id: string;
    name: string;
    phoneNumber: string;
  };
}

export default function PatientHomePage() {
  const router = useRouter();
  const { user, isDoctor } = useAuth();

  // Strict role separation: If doctor accesses patient portal, redirect immediately to Doctor Command Center
  useEffect(() => {
    if (user?.role === 'DOCTOR') {
      router.replace('/doctor/dashboard');
    }
  }, [user, router]);

  // Booking Form State
  const [doctorProfile, setDoctorProfile] = useState<DoctorProfileView | null>(null);
  const [appointmentType, setAppointmentType] = useState<'ONLINE' | 'OFFLINE'>('ONLINE');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [dateOptions, setDateOptions] = useState<DateOption[]>([]);
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Patient inputs - default to logged-in user or empty
  const [bookingFor, setBookingFor] = useState<'SELF' | 'FAMILY'>('SELF');
  const [familyMemberName, setFamilyMemberName] = useState('');
  const [familyRelation, setFamilyRelation] = useState('Spouse');
  const [patientGender, setPatientGender] = useState('');
  const [patientDob, setPatientDob] = useState('');
  const [patientName, setPatientName] = useState(user?.name || '');
  const [patientPhone, setPatientPhone] = useState(user?.phoneNumber || '');
  const [symptoms, setSymptoms] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<ConfirmedBooking | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const targetSlotIsoRef = useRef<string | null>(null);

  // Load Doctor Profile from DB
  useEffect(() => {
    async function loadDoctor() {
      try {
        const res = await fetch('/api/doctor/profile');
        const data = await res.json();
        if (data.profile) {
          setDoctorProfile(data.profile);
        }
      } catch (err) {
        console.error('Failed to load doctor profile:', err);
      }
    }
    loadDoctor();
  }, []);

  // 1. Restore draft selections from sessionStorage on mount
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(BOOKING_DRAFT_KEY);
      if (saved) {
        const parsed: BookingDraft = JSON.parse(saved);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
        if (parsed.appointmentType) setAppointmentType(parsed.appointmentType);
        if (parsed.selectedDate) setSelectedDate(parsed.selectedDate);
        if (parsed.selectedSlotIso) targetSlotIsoRef.current = parsed.selectedSlotIso;
        if (parsed.symptoms) setSymptoms(parsed.symptoms);
        if (parsed.patientName && !user?.name) setPatientName(parsed.patientName);
        if (parsed.patientPhone && !user?.phoneNumber) setPatientPhone(parsed.patientPhone);
      }
    } catch (_) {}
  }, []);

  // Helper to persist draft state so everything selected is remembered
  const persistDraft = useCallback(
    (overrides: Partial<BookingDraft> = {}) => {
      try {
        const currentRaw = sessionStorage.getItem(BOOKING_DRAFT_KEY);
        const existing: Partial<BookingDraft> = currentRaw ? JSON.parse(currentRaw) : {};
        const updated: BookingDraft = {
          appointmentType: overrides.appointmentType ?? existing.appointmentType ?? appointmentType,
          selectedDate: overrides.selectedDate ?? existing.selectedDate ?? selectedDate,
          selectedSlotIso:
            overrides.selectedSlotIso !== undefined
              ? overrides.selectedSlotIso
              : (selectedSlot?.isoString ?? existing.selectedSlotIso ?? null),
          selectedSlotTime:
            overrides.selectedSlotTime !== undefined
              ? overrides.selectedSlotTime
              : (selectedSlot?.time ?? existing.selectedSlotTime ?? null),
          patientName: overrides.patientName ?? existing.patientName ?? patientName,
          patientPhone: overrides.patientPhone ?? existing.patientPhone ?? patientPhone,
          symptoms: overrides.symptoms ?? existing.symptoms ?? symptoms,
          autoSubmitAfterAuth: overrides.autoSubmitAfterAuth ?? existing.autoSubmitAfterAuth ?? false,
        };
        sessionStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify(updated));
      } catch (_) {}
    },
    [appointmentType, selectedDate, selectedSlot, patientName, patientPhone, symptoms]
  );

  // Previously Booked Slots (Logged-in Patient Appointments strictly)
  const [bookedAppointments, setBookedAppointments] = useState<AppointmentItem[]>([]);
  const [loadingAppointments, setLoadingAppointments] = useState(true);
  const [onlineModeEnabled, setOnlineModeEnabled] = useState(true);
  const [offlineModeEnabled, setOfflineModeEnabled] = useState(true);

  // Sync doctor's live Online / In-Clinic availability
  useEffect(() => {
    fetch('/api/doctor/profile')
      .then((r) => r.json())
      .then((data) => {
        if (data?.profile) {
          const onlineOn = Boolean(data.profile.isOnlineEnabled);
          const offlineOn = Boolean(data.profile.isOfflineEnabled);
          setOnlineModeEnabled(onlineOn);
          setOfflineModeEnabled(offlineOn);
          if (!onlineOn && offlineOn) {
            setAppointmentType('OFFLINE');
          } else if (onlineOn && !offlineOn) {
            setAppointmentType('ONLINE');
          }
        }
      })
      .catch(() => {});
  }, []);

  // Initialize date options on mount
  useEffect(() => {
    const opts: DateOption[] = [];
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
    setSelectedDate((prev) => prev || tomorrowStr);

    for (let i = 0; i < 6; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i + 1);
      opts.push({
        dateStr: d.toISOString().split('T')[0],
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNumber: d.getDate(),
        month: d.toLocaleDateString('en-US', { month: 'short' }),
      });
    }
    setDateOptions(opts);
  }, []);

  // Fetch slots whenever date or appointmentType changes
  useEffect(() => {
    if (!selectedDate) return;

    async function fetchSlots() {
      setLoadingSlots(true);
      setBookingError(null);
      try {
        const res = await fetch(
          `/api/appointments?slots=true&date=${selectedDate}&type=${appointmentType}`
        );
        const data = await res.json();
        if (data.slots) {
          setSlots(data.slots);

          // Restore exact slot if remembered
          const targetIso = targetSlotIsoRef.current;
          const matchingTarget = targetIso
            ? data.slots.find((s: TimeSlot) => s.isoString === targetIso && s.available)
            : null;

          if (matchingTarget) {
            setSelectedSlot(matchingTarget);
            targetSlotIsoRef.current = null;
          } else if (
            selectedSlot &&
            data.slots.some((s: TimeSlot) => s.isoString === selectedSlot.isoString && s.available)
          ) {
            // Keep current valid selection
          } else {
            const firstAvailable = data.slots.find((s: TimeSlot) => s.available);
            setSelectedSlot(firstAvailable || null);
          }
        }
      } catch (err) {
        console.error('Error fetching slots:', err);
      } finally {
        setLoadingSlots(false);
      }
    }

    fetchSlots();
  }, [selectedDate, appointmentType]);

  // Fetch logged-in Patient's Appointments strictly
  const fetchBookedAppointments = useCallback(async (phoneOverride?: string) => {
    const targetPhone = phoneOverride || user?.phoneNumber;
    if (!targetPhone) {
      setBookedAppointments([]);
      setLoadingAppointments(false);
      return;
    }

    setLoadingAppointments(true);
    try {
      const res = await fetch(`/api/appointments?patientPhone=${encodeURIComponent(targetPhone)}`);
      const data = await res.json();
      if (data.appointments) {
        setBookedAppointments(data.appointments);
      } else {
        setBookedAppointments([]);
      }
    } catch (err) {
      console.error('Error fetching patient appointments:', err);
    } finally {
      setLoadingAppointments(false);
    }
  }, [user?.phoneNumber]);

  const handleCancelAppointment = async (id: string) => {
    if (!confirm('Are you sure you want to cancel this appointment?')) return;
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CANCELLED' }),
      });
      if (res.ok) {
        fetchBookedAppointments();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || 'Failed to cancel appointment');
      }
    } catch (err) {
      console.error('Cancel appointment error:', err);
      alert('Failed to cancel appointment. Please contact clinic reception.');
    }
  };

  useEffect(() => {
    if (user?.phoneNumber) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
      fetchBookedAppointments(user.phoneNumber);
    } else {
      setBookedAppointments([]);
      setLoadingAppointments(false);
    }
  }, [user?.phoneNumber, fetchBookedAppointments]);

  // Execution engine for confirmed booking
  const executeBooking = async ({
    slot,
    type,
    name,
    phone,
    complaint,
  }: {
    slot: TimeSlot;
    type: 'ONLINE' | 'OFFLINE';
    name: string;
    phone: string;
    complaint: string;
  }) => {
    setSubmitting(true);
    setBookingError(null);

    try {
      const cleanName = name.trim() || 'Patient';
      const cleanPhone = phone.trim();

      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientPhone: cleanPhone,
          patientName: user?.name || cleanName,
          bookedForName: bookingFor === 'FAMILY' ? (familyMemberName.trim() || cleanName) : cleanName,
          relation: bookingFor === 'FAMILY' ? familyRelation : 'Self',
          gender: patientGender || undefined,
          dateOfBirth: patientDob || undefined,
          doctorId: doctorProfile?.id,
          scheduledAt: slot.isoString,
          appointmentType: type,
          chiefComplaint: complaint || 'General consultation',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete booking');

      setConfirmedBooking(data.appointment);
      try {
        sessionStorage.removeItem(BOOKING_DRAFT_KEY);
      } catch (_) {}
      fetchBookedAppointments();

      setTimeout(() => {
        const el = document.getElementById('book-slots');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } catch (err: unknown) {
      console.error('Booking failed:', err);
      setBookingError(toErrorMessage(err, 'Booking failed'));
      const el = document.getElementById('book-slots');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      setSubmitting(false);
    }
  };

  // Synchronize authenticated user & complete pending booking flow seamlessly
  useEffect(() => {
    if (!user) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
    if (user.name) setPatientName(user.name);
    if (user.phoneNumber) setPatientPhone(user.phoneNumber);

    try {
      const raw = sessionStorage.getItem(BOOKING_DRAFT_KEY);
      if (!raw) return;
      const draft: BookingDraft = JSON.parse(raw);

      if (draft.appointmentType) setAppointmentType(draft.appointmentType);
      if (draft.selectedDate && draft.selectedDate !== selectedDate) {
        setSelectedDate(draft.selectedDate);
      }
      if (draft.symptoms) setSymptoms(draft.symptoms);

      // User clicked Book earlier while unauthenticated: auto-submit now!
      if (draft.autoSubmitAfterAuth && draft.selectedSlotIso) {
        draft.autoSubmitAfterAuth = false;
        sessionStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify(draft));

        const slotToBook: TimeSlot = {
          time: draft.selectedSlotTime || 'Selected Slot',
          isoString: draft.selectedSlotIso,
          available: true,
        };

        executeBooking({
          slot: slotToBook,
          type: draft.appointmentType || appointmentType,
          name: user.name || draft.patientName || patientName,
          phone: user.phoneNumber || draft.patientPhone || patientPhone,
          complaint: draft.symptoms || symptoms || 'General medical checkup',
        });
      }
    } catch (e) {
      console.error('Error handling post-auth booking:', e);
    }
  }, [user]);

  // Handle Visual Slot Booking Submission
  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) {
      setBookingError('Please select a time slot.');
      return;
    }

    // Always remember every selection made
    const currentDraft: BookingDraft = {
      appointmentType,
      selectedDate,
      selectedSlotIso: selectedSlot.isoString,
      selectedSlotTime: selectedSlot.time,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      symptoms: symptoms.trim(),
      autoSubmitAfterAuth: true,
    };
    try {
      sessionStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify(currentDraft));
    } catch (_) {}

    // If login is not done, ask them to login or sign up with the auth modal!
    if (!user) {
      openAuthModal('LOGIN', 'PATIENT', {
        reason: 'booking',
        prefillName: patientName.trim(),
        prefillPhone: patientPhone.trim(),
      });
      return;
    }

    // If logged in: execute booking
    await executeBooking({
      slot: selectedSlot,
      type: appointmentType,
      name: patientName.trim() || user.name,
      phone: patientPhone.trim() || user.phoneNumber,
      complaint: symptoms.trim() || 'General medical checkup',
    });
  };

  const displayedAppointments = bookedAppointments;

  // Strict role separation: If doctor is signed in, they never view the patient portal
  if (user?.role === 'DOCTOR') {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[#fafbfd]">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">Opening Doctor Command Center...</p>
        </div>
      </div>
    );
  }

  const patientFirstName = user?.name
    ? user.name.replace(/^Dr\.\s*/i, '').trim().split(' ')[0]
    : null;

  return (
    <div className="bg-transparent text-[#0f172a]">
      {/* SECTION 1: HERO SECTION - Full Viewport Screen Length Patient Hero */}
      <WaterZoomBackground id="assistant" className="border-b border-white/80 min-h-[calc(100vh-64px)] flex flex-col justify-between">
        {/* Top Recognition Row: Patient Greeting & Practice Status */}
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#0f172a] text-white flex items-center justify-center font-black text-sm shadow-md border border-white/40 shrink-0">
              {patientFirstName ? patientFirstName.charAt(0).toUpperCase() : 'CS'}
            </div>
            <div>
              <h2 className="text-2xl sm:text-3xl font-black text-[#0f172a] tracking-tight leading-tight flex items-center gap-2">
                {patientFirstName ? `Hi, ${patientFirstName}` : 'CareSync Telehealth'}
                {patientFirstName && <span className="text-xl">👋</span>}
              </h2>
              <p className="text-xs text-slate-600 font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Dr. Priya Sharma Clinic • Consultations Active (9AM – 5PM)</span>
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2.5">
            <a
              href="#book-slots"
              className="px-3.5 py-1.5 rounded-full bg-white/75 hover:bg-white text-xs font-bold text-slate-700 hover:text-blue-600 border border-white/90 shadow-2xs backdrop-blur-md transition-all"
            >
              📅 Choose Slot
            </a>
            <a
              href="#my-bookings"
              className="px-3.5 py-1.5 rounded-full bg-white/75 hover:bg-white text-xs font-bold text-slate-700 hover:text-emerald-600 border border-white/90 shadow-2xs backdrop-blur-md transition-all"
            >
              📋 My Bookings ({bookedAppointments.length})
            </a>
          </div>
        </div>

        {/* Center Section: Headline & Locked 65% Screen Width Prompt Box */}
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-auto py-6 flex flex-col items-center justify-center">
          {/* Dynamic Rotating Headline showing all patient capabilities */}
          <RotatingHeroHeadline />

          {/* The Centerpiece: Prompt Input Box (Strictly 65% width on laptop, locked 260px height) */}
          <WhatsAppPromptHero onBookingSuccess={fetchBookedAppointments} />
        </div>

        {/* Bottom spacer above ECG vital wave */}
        <div className="h-6 shrink-0" />
      </WaterZoomBackground>

      {/* SECTION 1.5: CLINICAL PERFORMANCE TELEMETRY RIBBON - Rolling Counters */}
      <section className="border-b border-white/80 bg-white/50 backdrop-blur-xl py-7 shadow-[0_4px_24px_rgba(30,58,138,0.03)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div className="space-y-0.5">
              <span className="text-2xl sm:text-3xl font-black text-[#0f172a] tracking-tight block">
                <AnimatedCounter value={1420} suffix="+" />
              </span>
              <span className="text-xs text-slate-600 font-semibold block">
                Consults Delivered
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-2xl sm:text-3xl font-black text-[#0f172a] tracking-tight block">
                <AnimatedCounter value={99.4} decimals={1} suffix="%" />
              </span>
              <span className="text-xs text-slate-600 font-semibold block">
                Triage Accuracy
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-2xl sm:text-3xl font-black text-[#0f172a] tracking-tight block">
                <AnimatedCounter value={4.2} decimals={1} suffix="m" />
              </span>
              <span className="text-xs text-slate-600 font-semibold block">
                Avg Response Time
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-2xl sm:text-3xl font-black text-[#0f172a] tracking-tight block">
                <AnimatedCounter value={100} suffix="%" />
              </span>
              <span className="text-xs text-slate-600 font-semibold block">
                Private Health Data
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: DOCTOR PROFILE & CLINIC SHOWCASE */}
      <section id="doctor-clinic" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 border-b border-white/80 scroll-mt-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Card 1: Doctor Profile - Organic Living Glass */}
          <div className="organic-glass-card rounded-3xl p-7 sm:p-9 border border-white/90 flex flex-col justify-between shadow-[0_12px_40px_rgba(15,23,42,0.06)]">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f172a] bg-white/85 border border-white/90 px-3.5 py-1.5 rounded-full shadow-2xs backdrop-blur-md">
                <Award className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Principal Cardiologist & Physician</span>
              </div>

              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden shrink-0 border-2 border-white/90 shadow-md">
                  <Image
                    src="/images/dr-priya-sharma.jpg"
                    alt="Dr. Priya Sharma, MBBS, MD"
                    fill
                    className="object-cover"
                  />
                </div>

                <div className="space-y-1.5 text-center sm:text-left">
                  <h3 className="text-2xl font-black text-[#0f172a] tracking-tight">
                    {doctorProfile?.fullName || 'Dr. Priya Sharma, MD'}
                  </h3>
                  <p className="text-xs font-semibold text-slate-700">
                    {doctorProfile?.specialization || 'Cardiology & General Medicine'}
                  </p>
                  <div className="flex items-center justify-center sm:justify-start gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1 font-bold text-[#0f172a]">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                      4.9 (840+ Patients)
                    </span>
                    <span>•</span>
                    <span>12+ Years Exp</span>
                  </div>
                  <p className="text-xs text-slate-600 pt-1 leading-relaxed">
                    {doctorProfile?.bio ||
                      'Preventive cardiology, hypertension management, lifestyle guidance, and patient-first telemedicine. Fluent in English, Hindi, and Marwari.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/80 text-center">
                <div className="p-3 bg-white/75 rounded-xl border border-white/90 backdrop-blur-md shadow-2xs">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Fee</span>
                  <span className="text-base font-black text-[#0f172a] tabular-nums">
                    ₹{doctorProfile?.consultationFee || 500}
                  </span>
                </div>
                <div className="p-3 bg-white/75 rounded-xl border border-white/90 backdrop-blur-md shadow-2xs">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Duration</span>
                  <span className="text-base font-black text-[#0f172a] tabular-nums">
                    {doctorProfile?.slotDurationMinutes || 20} Mins
                  </span>
                </div>
                <div className="p-3 bg-white/75 rounded-xl border border-white/90 backdrop-blur-md shadow-2xs">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Hours</span>
                  <span className="text-xs font-bold text-[#0f172a] block mt-0.5">Mon–Sat 9AM–5PM</span>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-white/80 flex items-center justify-between text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>Verified Medical Council Member</span>
              </span>
              <a href="#book-slots" className="font-bold text-blue-600 hover:text-blue-700 hover:underline">
                Book Consultation →
              </a>
            </div>
          </div>

          {/* Card 2: Modern Clinic Gallery - Organic Living Glass */}
          <div className="organic-glass-card rounded-3xl p-7 sm:p-9 border border-white/90 flex flex-col justify-between shadow-[0_12px_40px_rgba(15,23,42,0.06)]">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f172a] bg-white/85 border border-white/90 px-3.5 py-1.5 rounded-full shadow-2xs backdrop-blur-md">
                <Building2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Verified Clinical Facility</span>
              </div>

              <div className="relative w-full h-48 sm:h-52 rounded-2xl overflow-hidden border border-white/90 shadow-sm">
                <Image
                  src="/images/clinic-reception.jpg"
                  alt="CareSync Clinic Reception"
                  fill
                  className="object-cover"
                />
              </div>

              <div>
                <h3 className="text-xl font-black text-[#0f172a] tracking-tight">
                  {doctorProfile?.fullName?.replace(/,\s*MD$/i, '') || 'Dr. Priya Sharma'} Medical Clinic
                </h3>
                <p className="text-xs text-slate-600 mt-1 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {doctorProfile?.clinicAddress ||
                      'Suite 204, 100ft Road, Indiranagar, Bengaluru, Karnataka 560038'}
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-700">
                <div className="flex items-center gap-2 bg-white/75 p-2.5 rounded-xl border border-white/90 backdrop-blur-md shadow-2xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Google Meet Video Suite</span>
                </div>
                <div className="flex items-center gap-2 bg-white/75 p-2.5 rounded-xl border border-white/90 backdrop-blur-md shadow-2xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>In-Clinic ECG & Vitals</span>
                </div>
                <div className="flex items-center gap-2 bg-white/75 p-2.5 rounded-xl border border-white/90 backdrop-blur-md shadow-2xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Digital Prescription SMS</span>
                </div>
                <div className="flex items-center gap-2 bg-white/75 p-2.5 rounded-xl border border-white/90 backdrop-blur-md shadow-2xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Full Patient Privacy</span>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-white/80 flex items-center justify-between text-xs text-slate-600">
              <span>Monday to Saturday: 9:00 AM – 5:00 PM</span>
              <a
                href="https://maps.google.com/?q=Indiranagar+100ft+Road+Bengaluru"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#0f172a] hover:text-blue-600 hover:underline flex items-center gap-1"
              >
                <span>Clinic Directions</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: THE CAL.COM VISUAL TIME SLOT PICKER */}
      <section id="book-slots" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 scroll-mt-20">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/80 border border-white/90 text-xs font-semibold text-[#0f172a] mb-2 backdrop-blur-md shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
            <span className="uppercase tracking-wider text-[11px] font-bold">Appointment Slot Matrix</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-black text-[#0f172a] tracking-tight text-balance">
            Select Your Preferred Date & Time
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1.5 max-w-lg mx-auto">
            Directly select available morning or afternoon slots with Dr. Priya Sharma. All reservations automatically synchronize with Maya AI in real time.
          </p>
        </div>

        {confirmedBooking ? (
          /* Confirmation Card with Organic Living Glass styling */
          <div className="organic-glass-card rounded-3xl p-8 sm:p-10 border border-white/90 shadow-[0_16px_48px_rgba(15,23,42,0.08)] text-center max-w-xl mx-auto">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4 border border-emerald-200">
              <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
            </div>

            <h3 className="text-2xl font-black text-[#0f172a] tracking-tight">Appointment Confirmed!</h3>
            <p className="text-slate-600 text-xs sm:text-sm mt-1">
              SMS notification sent to <strong className="text-[#0f172a] tabular-nums">{confirmedBooking.patient?.phoneNumber}</strong> and Dr. Priya Sharma.
            </p>

            <div className="mt-6 p-6 rounded-2xl bg-white/80 border border-white/90 backdrop-blur-md text-left space-y-3.5 text-xs shadow-2xs">
              <div className="flex justify-between items-center pb-2.5 border-b border-slate-200/80">
                <span className="text-slate-500">Booking ID:</span>
                <span className="font-mono font-extrabold text-sm tracking-wider px-2.5 py-0.5 rounded-md bg-[#0f172a] text-white">
                  {confirmedBooking.bookingCode || confirmedBooking.id?.slice(0, 7).toUpperCase()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Visit Mode:</span>
                <span className="font-bold text-[#0f172a]">{confirmedBooking.appointmentType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Scheduled Time:</span>
                <span className="font-bold text-[#0f172a] tabular-nums">
                  {new Date(confirmedBooking.scheduledAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Doctor:</span>
                <span className="font-bold text-[#0f172a]">Dr. Priya Sharma, MD</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Patient:</span>
                <span className="font-bold text-[#0f172a]">
                  {confirmedBooking.bookedForName || confirmedBooking.patient?.name}
                  {confirmedBooking.relation && confirmedBooking.relation !== 'Self'
                    ? ` (${confirmedBooking.relation})`
                    : ''}
                </span>
              </div>

              {confirmedBooking.meetLink && (
                <div className="pt-3.5 border-t border-slate-200/80 space-y-2">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Google Meet Telehealth Video Link
                  </span>
                  <a
                    href={confirmedBooking.meetLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors shadow-2xs"
                  >
                    <Video className="w-4 h-4" aria-hidden="true" />
                    <span>Join Google Meet Call</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                  </a>
                </div>
              )}

              {/* 1-Click Add to Google Calendar */}
              <div className="pt-1">
                <a
                  href={generateGoogleCalendarUrl({
                    title: `CareSync: Dr. Priya Sharma (${confirmedBooking.appointmentType})`,
                    description: `CareSync Telehealth Consultation with Dr. Priya Sharma.\nMeet Link: ${confirmedBooking.meetLink || 'In-Clinic'}\nPatient: ${confirmedBooking.patient?.name}`,
                    location: confirmedBooking.meetLink || 'Suite 204, CareSync Medical Hub, Indiranagar, Bengaluru',
                    startTime: new Date(confirmedBooking.scheduledAt),
                    endTime: new Date(new Date(confirmedBooking.scheduledAt).getTime() + 20 * 60 * 1000),
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-white/90 hover:bg-white border border-white/90 text-[#0f172a] font-semibold text-xs transition-colors shadow-2xs"
                >
                  <CalendarPlus className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Add to Google Calendar</span>
                </a>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmedBooking(null)}
              className="mt-6 text-xs text-[#0f172a] font-bold hover:underline cursor-pointer"
            >
              ← Book another consultation
            </button>
          </div>
        ) : (
          /* Normal Visual Slot Picker Form - Organic Living Glass */
          <form onSubmit={handleBookingSubmit} className="organic-glass-card rounded-3xl p-6 sm:p-9 border border-white/90 shadow-[0_16px_48px_rgba(15,23,42,0.06)] space-y-8">
            {/* Step 1: Visit Type */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                1. Select Consultation Mode
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  disabled={!onlineModeEnabled}
                  onClick={() => {
                    if (!onlineModeEnabled) return;
                    setAppointmentType('ONLINE');
                    persistDraft({ appointmentType: 'ONLINE' });
                  }}
                  className={`p-4 rounded-2xl border text-left transition-colors flex items-start gap-4 backdrop-blur-md ${
                    !onlineModeEnabled
                      ? 'border-slate-200 bg-slate-100/70 opacity-60 cursor-not-allowed'
                      : appointmentType === 'ONLINE'
                      ? 'border-[#0f172a] bg-white/90 ring-2 ring-[#0f172a] shadow-sm cursor-pointer'
                      : 'border-white/80 bg-white/60 hover:bg-white/80 cursor-pointer'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-[#0f172a] text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Video className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#0f172a] block">
                        Online Video Consultation
                      </span>
                      {!onlineModeEnabled && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">
                          Paused
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-600 mt-0.5 block">
                      {onlineModeEnabled
                        ? 'Google Meet link generated automatically. Join from phone or PC.'
                        : 'Currently paused by the doctor.'}
                    </span>
                    <span className="inline-block mt-2 text-[11px] font-bold text-[#0f172a] bg-white/80 border border-white/90 px-2 py-0.5 rounded shadow-2xs">
                      ₹500 • 20 mins
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!offlineModeEnabled}
                  onClick={() => {
                    if (!offlineModeEnabled) return;
                    setAppointmentType('OFFLINE');
                    persistDraft({ appointmentType: 'OFFLINE' });
                  }}
                  className={`p-4 rounded-2xl border text-left transition-colors flex items-start gap-4 backdrop-blur-md ${
                    !offlineModeEnabled
                      ? 'border-slate-200 bg-slate-100/70 opacity-60 cursor-not-allowed'
                      : appointmentType === 'OFFLINE'
                      ? 'border-[#0f172a] bg-white/90 ring-2 ring-[#0f172a] shadow-sm cursor-pointer'
                      : 'border-white/80 bg-white/60 hover:bg-white/80 cursor-pointer'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Building2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#0f172a] block">
                        In-Clinic Physical Visit
                      </span>
                      {!offlineModeEnabled && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">
                          Paused
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-600 mt-0.5 block">
                      {offlineModeEnabled
                        ? 'Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru.'
                        : 'Currently paused by the doctor.'}
                    </span>
                    <span className="inline-block mt-2 text-[11px] font-bold text-[#0f172a] bg-white/80 border border-white/90 px-2 py-0.5 rounded shadow-2xs">
                      ₹500 • 20 mins
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 2: Select Date (Cal.com style strip) */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                2. Select Date
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {dateOptions.map((opt) => {
                  const isSelected = selectedDate === opt.dateStr;
                  return (
                    <button
                      key={opt.dateStr}
                      type="button"
                      onClick={() => {
                        setSelectedDate(opt.dateStr);
                        if (selectedSlot) {
                          targetSlotIsoRef.current = selectedSlot.isoString;
                        }
                        persistDraft({ selectedDate: opt.dateStr });
                      }}
                      className={`p-3.5 rounded-xl border text-center transition-colors cursor-pointer backdrop-blur-md ${
                        isSelected
                          ? 'border-[#0f172a] bg-[#0f172a] text-white shadow-sm'
                          : 'border-white/80 bg-white/70 hover:bg-white text-[#0f172a] shadow-2xs'
                      }`}
                    >
                      <span className="text-[11px] uppercase font-bold block opacity-80">
                        {opt.dayName}
                      </span>
                      <span className="text-base font-black block my-0.5 tabular-nums">
                        {opt.dayNumber}
                      </span>
                      <span className="text-[10px] block opacity-80">{opt.month}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Available Slots Grid */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  3. Select Open Slot (20 Mins)
                </label>
                {selectedSlot && (
                  <span className="text-xs font-bold text-[#0f172a] bg-white/90 border border-white/90 px-2.5 py-0.5 rounded-md tabular-nums shadow-2xs">
                    Selected: {selectedSlot.time}
                  </span>
                )}
              </div>

              {loadingSlots ? (
                <div className="py-8 text-center text-slate-500 text-xs">
                  <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-[#0f172a]" aria-hidden="true" />
                  <span>Checking open slots…</span>
                </div>
              ) : slots.length === 0 ? (
                <div className="p-4 bg-white/60 border border-white/80 rounded-xl text-xs text-slate-600">
                  No slots available for this date. Please select another day above.
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Morning Slots */}
                  <div>
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                      Morning (09:00 AM – 12:00 PM)
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {slots
                        .filter((s) => s.time.includes('AM'))
                        .map((slot) => {
                          const isSelected = selectedSlot?.isoString === slot.isoString;
                          return (
                            <button
                              key={slot.isoString}
                              type="button"
                              disabled={!slot.available}
                              onClick={() => {
                                setSelectedSlot(slot);
                                persistDraft({
                                  selectedSlotIso: slot.isoString,
                                  selectedSlotTime: slot.time,
                                });
                              }}
                              className={`py-2 px-1 text-xs font-bold rounded-lg border transition-all duration-150 text-center tabular-nums cursor-pointer button-bounce ${
                                isSelected
                                  ? 'bg-[#0f172a] border-[#0f172a] text-white shadow-sm scale-[1.02]'
                                  : slot.available
                                  ? 'bg-white/80 border-white/90 hover:bg-white text-[#0f172a] shadow-2xs backdrop-blur-sm'
                                  : 'bg-slate-100/50 border-slate-200/50 text-slate-400 cursor-not-allowed line-through'
                              }`}
                            >
                              <span className="flex items-center justify-center gap-1">
                                {isSelected && <Check className="w-3 h-3 text-emerald-400 animate-pop-in" aria-hidden="true" />}
                                <span>{slot.time}</span>
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {/* Afternoon Slots */}
                  <div>
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                      Afternoon & Evening (12:00 PM – 05:00 PM)
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {slots
                        .filter((s) => s.time.includes('PM'))
                        .map((slot) => {
                          const isSelected = selectedSlot?.isoString === slot.isoString;
                          return (
                            <button
                              key={slot.isoString}
                              type="button"
                              disabled={!slot.available}
                              onClick={() => {
                                setSelectedSlot(slot);
                                persistDraft({
                                  selectedSlotIso: slot.isoString,
                                  selectedSlotTime: slot.time,
                                });
                              }}
                              className={`py-2 px-1 text-xs font-bold rounded-lg border transition-all duration-150 text-center tabular-nums cursor-pointer button-bounce ${
                                isSelected
                                  ? 'bg-[#0f172a] border-[#0f172a] text-white shadow-sm scale-[1.02]'
                                  : slot.available
                                  ? 'bg-white/80 border-white/90 hover:bg-white text-[#0f172a] shadow-2xs backdrop-blur-sm'
                                  : 'bg-slate-100/50 border-slate-200/50 text-slate-400 cursor-not-allowed line-through'
                              }`}
                            >
                              <span className="flex items-center justify-center gap-1">
                                {isSelected && <Check className="w-3 h-3 text-emerald-400 animate-pop-in" aria-hidden="true" />}
                                <span>{slot.time}</span>
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Step 4: Patient Info Form */}
            <div className="pt-4 border-t border-white/80 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                  4. Patient Information
                </label>

                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 w-fit">
                  <button
                    type="button"
                    onClick={() => setBookingFor('SELF')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      bookingFor === 'SELF'
                        ? 'bg-[#0f172a] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-[#0f172a]'
                    }`}
                  >
                    Myself
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingFor('FAMILY')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      bookingFor === 'FAMILY'
                        ? 'bg-[#0f172a] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-[#0f172a]'
                    }`}
                  >
                    Family Member
                  </button>
                </div>
              </div>

              {bookingFor === 'FAMILY' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-blue-50/60 border border-blue-200/70">
                  <div>
                    <label htmlFor="family-member-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      Family Member Full Name *
                    </label>
                    <input
                      id="family-member-name"
                      type="text"
                      required
                      value={familyMemberName}
                      onChange={(e) => setFamilyMemberName(e.target.value)}
                      placeholder="e.g. Aarav Gaur (Age 9)"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 text-[#0f172a]"
                    />
                  </div>
                  <div>
                    <label htmlFor="family-relation" className="block text-xs font-semibold text-slate-700 mb-1">
                      Relation
                    </label>
                    <select
                      id="family-relation"
                      value={familyRelation}
                      onChange={(e) => setFamilyRelation(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 text-[#0f172a]"
                    >
                      <option value="Spouse">Spouse</option>
                      <option value="Child">Child</option>
                      <option value="Parent">Parent</option>
                      <option value="Sibling">Sibling</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="patient-name-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    Patient Full Name *
                  </label>
                  <input
                    id="patient-name-input"
                    type="text"
                    value={patientName}
                    onChange={(e) => {
                      setPatientName(e.target.value);
                      persistDraft({ patientName: e.target.value });
                    }}
                    placeholder="e.g. Nilesh Gaur"
                    className="w-full bg-white/80 border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white text-[#0f172a] backdrop-blur-sm shadow-2xs"
                  />
                </div>

                <div>
                  <label htmlFor="patient-phone-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp / Phone Number (for SMS confirmation) *
                  </label>
                  <input
                    id="patient-phone-input"
                    type="tel"
                    value={patientPhone}
                    onChange={(e) => {
                      setPatientPhone(e.target.value);
                      persistDraft({ patientPhone: e.target.value });
                    }}
                    placeholder="+919876500001"
                    className="w-full bg-white/80 border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white text-[#0f172a] backdrop-blur-sm shadow-2xs"
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="patient-gender-input" className="block text-xs font-semibold text-slate-700 mb-1">
                      Gender (Optional)
                    </label>
                    <select
                      id="patient-gender-input"
                      value={patientGender}
                      onChange={(e) => setPatientGender(e.target.value)}
                      className="w-full bg-white/80 border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white text-[#0f172a] backdrop-blur-sm shadow-2xs"
                    >
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="patient-dob-input" className="block text-xs font-semibold text-slate-700 mb-1">
                      Date of Birth (Optional)
                    </label>
                    <input
                      id="patient-dob-input"
                      type="date"
                      value={patientDob}
                      onChange={(e) => setPatientDob(e.target.value)}
                      className="w-full bg-white/80 border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white text-[#0f172a] backdrop-blur-sm shadow-2xs"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="patient-symptoms-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    Symptoms or Reason for Consultation
                  </label>
                  <textarea
                    id="patient-symptoms-input"
                    rows={2}
                    value={symptoms}
                    onChange={(e) => {
                      setSymptoms(e.target.value);
                      persistDraft({ symptoms: e.target.value });
                    }}
                    placeholder="Briefly describe what you are experiencing (e.g. blood pressure check, routine review, seasonal allergies)…"
                    className="w-full bg-white/80 border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white text-[#0f172a] backdrop-blur-sm shadow-2xs"
                  />
                </div>
              </div>
            </div>

            {bookingError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{bookingError}</span>
              </div>
            )}

            {/* Solid Primary Submit Button */}
            <button
              type="submit"
              disabled={submitting || !selectedSlot}
              className="w-full py-3.5 px-6 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none shadow-md"
            >
              <Calendar className="w-4 h-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Confirming with Doctor…'
                  : selectedSlot
                  ? `Book Consultation for ${selectedSlot.time} (₹500)`
                  : 'Select a time slot to continue'}
              </span>
            </button>
          </form>
        )}
      </section>

      {/* SECTION 5: PREVIOUSLY BOOKED SLOTS (PATIENT MY BOOKINGS) */}
      <section id="my-bookings" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-white/80 scroll-mt-20">
        <div className="organic-glass-card rounded-3xl border border-white/90 p-6 sm:p-9 shadow-[0_16px_48px_rgba(15,23,42,0.06)]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 pb-6 border-b border-white/80">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-white/90 text-xs font-semibold text-[#0f172a] mb-2 backdrop-blur-md shadow-2xs">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Patient Portal</span>
              </div>
              <h2 className="text-2xl font-black text-[#0f172a] tracking-tight">Your Scheduled Appointments</h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Review confirmed teleconsultations, access Google Meet rooms, or synchronize with Google Calendar.
              </p>
            </div>

            {/* Right Action: Appointment status badge and Refresh */}
            <div className="flex flex-wrap items-center gap-2">
              {user ? (
                <>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-2xs">
                    <span>
                      {bookedAppointments.length}{' '}
                      {bookedAppointments.length === 1 ? 'Appointment' : 'Appointments'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => fetchBookedAppointments()}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0f172a] bg-white/80 hover:bg-white border border-white/90 px-3 py-1.5 rounded-xl transition-colors cursor-pointer backdrop-blur-md shadow-2xs"
                    aria-label="Refresh booking list"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loadingAppointments ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('LOGIN', 'PATIENT')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 px-3.5 py-1.5 rounded-xl transition-colors cursor-pointer shadow-2xs"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign In to View</span>
                </button>
              )}
            </div>
          </div>

          {!user ? (
            <div className="py-12 text-center text-slate-500 text-sm max-w-md mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-500">
                <User className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="font-bold text-[#0f172a] text-base">Sign in to view your appointments</p>
              <p className="text-xs text-slate-600 mt-1 mb-4">
                Your medical consultations and video links are securely protected under your account.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal('LOGIN', 'PATIENT')}
                className="inline-flex items-center gap-2 py-2 px-4 rounded-xl bg-[#0f172a] text-white text-xs font-bold hover:bg-[#1e293b] transition-colors cursor-pointer shadow-sm"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In / Create Account</span>
              </button>
            </div>
          ) : loadingAppointments ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#0f172a]" aria-hidden="true" />
              <span>Loading scheduled appointments…</span>
            </div>
          ) : displayedAppointments.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              <Calendar className="w-8 h-8 mx-auto mb-2 text-slate-400" aria-hidden="true" />
              <p className="font-bold text-[#0f172a]">No appointments scheduled yet.</p>
              <p className="text-xs text-slate-600 mt-1">Book an appointment using the slot picker above or Maya AI below.</p>
            </div>
          ) : (
            (() => {
              const upcomingAppointments = displayedAppointments.filter(
                (a) => a.status !== 'COMPLETED' && a.status !== 'CANCELLED'
              );
              const pastAppointments = displayedAppointments.filter(
                (a) => a.status === 'COMPLETED' || a.status === 'CANCELLED'
              );

              const renderAppointmentCard = (appt: AppointmentItem) => {
                const isOnline = appt.appointmentType === 'ONLINE';
                const isCompleted = appt.status === 'COMPLETED';
                const isCancelled = appt.status === 'CANCELLED';
                const isActive = !isCompleted && !isCancelled;
                const scheduledDate = new Date(appt.scheduledAt);
                const endDate = new Date(scheduledDate.getTime() + (appt.durationMinutes || 20) * 60 * 1000);

                const calendarUrl = generateGoogleCalendarUrl({
                  title: `CareSync: Dr. Priya Sharma (${isOnline ? 'Online Video Visit' : 'In-Clinic Visit'})`,
                  description: isOnline
                    ? `CareSync Telehealth Consultation with Dr. Priya Sharma.\nGoogle Meet: ${appt.meetLink || 'Pending'}\nPatient: ${appt.patient?.name}`
                    : `CareSync In-Clinic Consultation with Dr. Priya Sharma.\nAddress: Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru`,
                  location: isOnline
                    ? (appt.meetLink || 'Google Meet')
                    : 'Suite 204, CareSync Medical Hub, 100ft Road, Indiranagar, Bengaluru',
                  startTime: scheduledDate,
                  endTime: endDate,
                });

                return (
                  <div
                    key={appt.id}
                    className={`rounded-2xl border p-5 transition-all shadow-sm ${
                      isActive
                        ? 'border-white/90 bg-white/85 backdrop-blur-md hover:border-blue-300'
                        : 'border-slate-200/80 bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                          isOnline
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-800 border border-slate-300'
                        }`}
                      >
                        {isOnline ? <Video className="w-3.5 h-3.5" aria-hidden="true" /> : <Building2 className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{isOnline ? 'ONLINE Video' : 'IN-CLINIC Visit'}</span>
                      </span>

                      {isCancelled ? (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                          <XCircle className="w-3 h-3 text-rose-600" aria-hidden="true" />
                          <span>Cancelled</span>
                        </span>
                      ) : isCompleted ? (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-blue-600" aria-hidden="true" />
                          <span>Completed</span>
                        </span>
                      ) : appt.status === 'CHECKED_IN' && appt.tokenNumber ? (
                        <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-md bg-amber-500 text-white flex items-center gap-1 shadow-2xs">
                          <span>Token #{appt.tokenNumber}</span>
                        </span>
                      ) : (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[#0f172a] text-white flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                          <span>Confirmed</span>
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-[#0f172a]">
                      Dr. Priya Sharma, MD
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5">
                      <p className="text-xs text-slate-500">Cardiology & General Medicine • ₹500</p>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-900 text-white tracking-wider">
                        Booking ID: {appt.bookingCode || appt.id.slice(0, 7).toUpperCase()}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs text-slate-700">
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span className="font-semibold text-[#0f172a] tabular-nums">
                          {scheduledDate.toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                        <span className="text-slate-500 tabular-nums">({appt.durationMinutes} mins)</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span>
                          Patient:{' '}
                          <strong className="text-[#0f172a]">
                            {appt.bookedForName || appt.patient?.name}
                          </strong>
                          {appt.relation && appt.relation !== 'Self' && (
                            <span className="ml-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                              {appt.relation}
                            </span>
                          )}{' '}
                          (<span className="tabular-nums">{appt.patient?.phoneNumber}</span>)
                        </span>
                      </div>

                      {(appt.gender || appt.dateOfBirth) && (
                        <div className="flex items-center gap-2 text-xs text-slate-600 pl-5">
                          {appt.gender && <span>Gender: <strong className="text-[#0f172a]">{appt.gender}</strong></span>}
                          {appt.gender && appt.dateOfBirth && <span>•</span>}
                          {appt.dateOfBirth && <span>DOB: <strong className="text-[#0f172a] tabular-nums">{appt.dateOfBirth}</strong></span>}
                        </div>
                      )}

                      {!isOnline && appt.status === 'CHECKED_IN' && appt.tokenNumber && (
                        <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-center justify-between">
                          <span>Checked In • Token #{appt.tokenNumber}</span>
                          <span className="font-bold">
                            {appt.patientsAhead === 0
                              ? "You're next!"
                              : `${appt.patientsAhead} patient${appt.patientsAhead === 1 ? '' : 's'} ahead of you`}
                          </span>
                        </div>
                      )}

                      {!isOnline && appt.status === 'SCHEDULED' && (
                        <p className="text-[11px] text-slate-500 pt-1">
                          Show your Booking ID at clinic reception to check in & get your Token #.
                        </p>
                      )}

                      {appt.chiefComplaint && (
                        <div className="flex items-start gap-2 pt-1 text-slate-600">
                          <FileText className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
                          <span>Reason: {appt.chiefComplaint}</span>
                        </div>
                      )}

                      {isCompleted && appt.doctorNotes && (
                        <div className="mt-2 p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950">
                          <span className="font-bold block mb-1">Consultation &amp; Clinical Notes:</span>
                          <span className="whitespace-pre-line leading-relaxed">{appt.doctorNotes}</span>
                        </div>
                      )}

                      {(appt.bloodPressure ||
                        appt.heartRate ||
                        appt.oxygenSaturation ||
                        appt.bodyTemperature ||
                        appt.respiratoryRate ||
                        appt.height ||
                        appt.weight) && (
                        <div className="pt-2 mt-2 border-t border-slate-200/70 flex flex-wrap gap-1.5 text-[11px]">
                          {appt.bloodPressure && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">Blood Pressure: <strong>{appt.bloodPressure}</strong></span>}
                          {appt.heartRate && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">Heart Rate: <strong>{appt.heartRate}</strong></span>}
                          {appt.oxygenSaturation && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">Oxygen Saturation: <strong>{appt.oxygenSaturation}</strong></span>}
                          {appt.bodyTemperature && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">Temperature: <strong>{appt.bodyTemperature}</strong></span>}
                          {appt.respiratoryRate && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">Respiratory Rate: <strong>{appt.respiratoryRate}</strong></span>}
                          {appt.height && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">Height: <strong>{appt.height}</strong></span>}
                          {appt.weight && <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">Weight: <strong>{appt.weight}</strong></span>}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons: Only shown for active (SCHEDULED / CHECKED_IN) bookings */}
                    {isActive && (
                      <div className="mt-4 pt-4 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
                        {isOnline && appt.meetLink && (
                          <a
                            href={appt.meetLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors shadow-2xs"
                          >
                            <Video className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Join Google Meet</span>
                            <ExternalLink className="w-3 h-3 opacity-80" aria-hidden="true" />
                          </a>
                        )}

                        {!isOnline && (
                          <a
                            href="https://maps.google.com/?q=Suite+204+CareSync+Medical+Hub+100ft+Road+Indiranagar+Bengaluru"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white font-semibold text-xs transition-colors shadow-2xs"
                          >
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Clinic Directions</span>
                            <ExternalLink className="w-3 h-3 opacity-80" aria-hidden="true" />
                          </a>
                        )}

                        <a
                          href={calendarUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/90 hover:bg-white border border-white/90 text-[#0f172a] font-semibold text-xs transition-colors shadow-2xs"
                          title="Add to Google Calendar"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          <span>Calendar</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => handleCancelAppointment(appt.id)}
                          className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-white/90 hover:bg-rose-50 border border-rose-200 text-rose-600 font-semibold text-xs transition-colors cursor-pointer"
                          title="Cancel this appointment"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              };

              return (
                <div className="space-y-8">
                  {upcomingAppointments.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {upcomingAppointments.map(renderAppointmentCard)}
                    </div>
                  ) : (
                    <div className="py-6 text-center text-slate-500 text-xs">
                      No upcoming appointments scheduled.
                    </div>
                  )}

                  {pastAppointments.length > 0 && (
                    <div className="pt-6 border-t border-slate-200/80 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold text-[#0f172a] uppercase tracking-wider">
                          Previous & Completed Bookings ({pastAppointments.length})
                        </h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {pastAppointments.map(renderAppointmentCard)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </div>
      </section>
    </div>
  );
}
