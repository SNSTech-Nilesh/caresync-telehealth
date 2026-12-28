'use client';
import type { ConfirmedBooking, DoctorProfileView } from '@/lib/types/booking';
import { errorMessage as toErrorMessage } from '@/lib/utils/errors';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Video,
  Building2,
  Calendar,
  Clock,
  User,
  Phone,
  FileText,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  CalendarPlus,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { generateGoogleCalendarUrl } from '@/lib/services/calendar-url';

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

export default function PatientBookingPage() {
  const [appointmentType, setAppointmentType] = useState<'ONLINE' | 'OFFLINE'>('ONLINE');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [dateOptions, setDateOptions] = useState<DateOption[]>([]);
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [doctorName, setDoctorName] = useState<string>('Our doctor');

  // Patient inputs
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('+919876500001');
  const [symptoms, setSymptoms] = useState('');

  // Booking states
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<ConfirmedBooking | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize date options on mount
  useEffect(() => {
    const opts: DateOption[] = [];
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
    setSelectedDate(tomorrowStr);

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
  // Show the primary doctor's real name instead of a hardcoded one.
  useEffect(() => {
    fetch('/api/doctor/profile')
      .then((r) => r.json())
      .then((d) => { if (d?.profile?.fullName) setDoctorName(d.profile.fullName); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    async function fetchSlots() {
      setLoadingSlots(true);
      setSelectedSlot(null);
      setError(null);
      try {
        const res = await fetch(
          `/api/appointments?slots=true&date=${selectedDate}&type=${appointmentType}`
        );
        const data = await res.json();
        if (data.slots) {
          setSlots(data.slots);
          const firstAvailable = data.slots.find((s: TimeSlot) => s.available);
          if (firstAvailable) setSelectedSlot(firstAvailable);
        }
      } catch (err) {
        console.error('Error fetching slots:', err);
      } finally {
        setLoadingSlots(false);
      }
    }
    fetchSlots();
  }, [selectedDate, appointmentType]);

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) {
      setError('Please choose a time slot.');
      return;
    }
    if (!patientName.trim()) {
      setError('Please provide your full name.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientPhone,
          patientName,
          scheduledAt: selectedSlot.isoString,
          appointmentType,
          chiefComplaint: symptoms || 'General medical checkup',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete booking');

      setConfirmedBooking(data.appointment);
    } catch (err: unknown) {
      setError(toErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Breadcrumb / Back link */}
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6b7280] hover:text-[#111111] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Clinic Overview</span>
        </Link>
        <span className="text-xs text-[#6b7280] flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
          <span>Non-Custodial Architecture</span>
        </span>
      </div>

      {/* Doctor Summary Header - Organic Living Glass Style */}
      <div className="organic-glass-card rounded-3xl p-6 sm:p-7 border border-white/90 mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-[0_12px_40px_rgba(15,23,42,0.06)]">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#0f172a] text-white flex items-center justify-center font-black text-lg shadow-sm border border-white/40">
            PS
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-[#0f172a] tracking-tight">
                {doctorName}
              </h1>
              <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs px-2.5 py-0.5 rounded-full font-bold shadow-2xs">
                Available
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Cardiology & General Physician • 12+ Years Experience
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Suite 204, CareSync Medical Hub, Indiranagar, Bengaluru
            </p>
          </div>
        </div>

        <div className="bg-white/80 border border-white/90 rounded-2xl p-4 text-left sm:text-right min-w-[160px] shadow-2xs backdrop-blur-md">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Consultation Fee
          </span>
          <span className="text-xl font-black text-[#0f172a] tabular-nums">₹500</span>
          <span className="text-[11px] text-slate-600 block mt-0.5 font-medium">20 Minutes Visit</span>
        </div>
      </div>

      {confirmedBooking ? (
        /* Booking Confirmation Card */
        <div className="organic-glass-card rounded-3xl p-8 sm:p-10 border border-white/90 text-center max-w-xl mx-auto shadow-[0_20px_50px_rgba(15,23,42,0.08)]">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4 border border-emerald-200 shadow-2xs">
            <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
          </div>

          <h2 className="text-2xl font-black text-[#0f172a] tracking-tight">Appointment Confirmed!</h2>
          <p className="text-[#6b7280] text-xs sm:text-sm mt-1">
            An SMS confirmation has been dispatched to{' '}
            <strong className="text-[#111111] tabular-nums">{confirmedBooking.patient?.phoneNumber}</strong> and {doctorName}.
          </p>

          <div className="mt-6 p-5 rounded-xl bg-[#f8f9fa] border border-[#e5e7eb] text-left space-y-3 text-xs">
            <div className="flex justify-between">
              <span className="text-[#6b7280]">Visit Mode:</span>
              <span className="font-semibold text-[#111111]">{confirmedBooking.appointmentType}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6b7280]">Scheduled Time:</span>
              <span className="font-semibold text-[#111111] tabular-nums">
                {new Date(confirmedBooking.scheduledAt).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6b7280]">Patient:</span>
              <span className="font-semibold text-[#111111]">{confirmedBooking.patient?.name}</span>
            </div>

            {confirmedBooking.meetLink && (
              <div className="pt-3 border-t border-[#e5e7eb] space-y-2">
                <span className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider block">
                  Google Meet Telehealth Room
                </span>
                <a
                  href={confirmedBooking.meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors"
                >
                  <Video className="w-4 h-4" aria-hidden="true" />
                  <span>Join Google Meet Call</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                </a>
              </div>
            )}

            <div className="pt-1">
              <a
                href={generateGoogleCalendarUrl({
                  title: `CareSync: ${doctorName} (${confirmedBooking.appointmentType})`,
                  description: `CareSync Telehealth Consultation with ${doctorName}.\nMeet Link: ${confirmedBooking.meetLink || 'In-Clinic'}\nPatient: ${confirmedBooking.patient?.name}`,
                  location: confirmedBooking.meetLink || 'Suite 204, CareSync Medical Hub, Indiranagar, Bengaluru',
                  startTime: new Date(confirmedBooking.scheduledAt),
                  endTime: new Date(new Date(confirmedBooking.scheduledAt).getTime() + 20 * 60 * 1000),
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full py-2 px-4 rounded-lg bg-white hover:bg-[#f8f9fa] border border-[#e5e7eb] text-[#111111] font-semibold text-xs transition-colors"
              >
                <CalendarPlus className="w-4 h-4 text-[#6b7280]" aria-hidden="true" />
                <span>Add to Google Calendar</span>
              </a>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-4 text-xs font-semibold">
            <button
              onClick={() => setConfirmedBooking(null)}
              className="text-[#111111] hover:underline cursor-pointer"
            >
              Book another consultation
            </button>
            <span className="text-[#e5e7eb]">•</span>
            <Link href="/" className="text-[#6b7280] hover:text-[#111111]">
              Return home
            </Link>
          </div>
        </div>
      ) : (
        /* Main Cal.com 2-Column Booking Workflow */
        <form onSubmit={handleBooking} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-7">
            {/* 1. Visit Type Selector */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6b7280] mb-3">
                1. Select Consultation Mode
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAppointmentType('ONLINE')}
                  className={`p-4 rounded-xl border text-left transition-colors flex items-start gap-3.5 cursor-pointer ${
                    appointmentType === 'ONLINE'
                      ? 'border-[#111111] bg-[#f8f9fa] ring-1 ring-[#111111]'
                      : 'border-[#e5e7eb] bg-white hover:bg-[#f8f9fa]'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-[#111111] text-white flex items-center justify-center shrink-0">
                    <Video className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-[#111111]">Online Video Consultation</h3>
                    <p className="text-xs text-[#6b7280] mt-0.5">
                      Connect from home via high-definition Google Meet call.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setAppointmentType('OFFLINE')}
                  className={`p-4 rounded-xl border text-left transition-colors flex items-start gap-3.5 cursor-pointer ${
                    appointmentType === 'OFFLINE'
                      ? 'border-[#111111] bg-[#f8f9fa] ring-1 ring-[#111111]'
                      : 'border-[#e5e7eb] bg-white hover:bg-[#f8f9fa]'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-neutral-700 text-white flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-[#111111]">In-Clinic Physical Visit</h3>
                    <p className="text-xs text-[#6b7280] mt-0.5">
                      Visit {doctorName} at Indiranagar CareSync Medical Hub.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* 2. Date Selection Strip */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6b7280] mb-3">
                2. Select Date
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {dateOptions.map((item) => (
                  <button
                    key={item.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(item.dateStr)}
                    className={`py-3 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                      selectedDate === item.dateStr
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#e5e7eb] bg-white hover:bg-[#f8f9fa] text-[#111111]'
                    }`}
                  >
                    <span className="block text-[11px] uppercase font-semibold opacity-80">
                      {item.dayName}
                    </span>
                    <span className="block text-base font-bold my-0.5 tabular-nums">
                      {item.dayNumber}
                    </span>
                    <span className="block text-[10px] opacity-80">{item.month}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Time Slots */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="text-xs font-bold uppercase tracking-wider text-[#6b7280]">
                  3. Available Time Slots (20 Mins)
                </label>
                <span className="text-xs text-[#6b7280] tabular-nums">
                  {slots.filter((s) => s.available).length} open slots
                </span>
              </div>

              {loadingSlots ? (
                <div className="py-8 text-center text-xs text-[#6b7280]">Loading open slots…</div>
              ) : slots.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#f8f9fa] border border-[#e5e7eb] text-center text-[#6b7280] text-xs">
                  No slots available on this date.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                  {slots.map((slot) => (
                    <button
                      key={slot.isoString}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setSelectedSlot(slot)}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors border tabular-nums cursor-pointer ${
                        !slot.available
                          ? 'border-[#f3f4f6] bg-[#f8f9fa] text-[#9ca3af] cursor-not-allowed line-through'
                          : selectedSlot?.isoString === slot.isoString
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-[#e5e7eb] bg-white text-[#111111] hover:bg-[#f8f9fa]'
                      }`}
                    >
                      {slot.time}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Symptoms / Notes */}
            <div>
              <label htmlFor="booking-symptoms" className="block text-xs font-bold uppercase tracking-wider text-[#6b7280] mb-2">
                4. Symptoms or Reason for Visit
              </label>
              <textarea
                id="booking-symptoms"
                rows={2}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="e.g. Routine blood pressure review, seasonal cold, chest tightness checkup…"
                className="w-full p-3 bg-[#f8f9fa] border border-[#e5e7eb] rounded-xl text-[#111111] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#111111] focus:bg-white"
              />
            </div>
          </div>

          {/* Right Sidebar: Patient Information & Final Action */}
          <div className="bg-[#f8f9fa] p-6 rounded-2xl border border-[#e5e7eb] h-fit space-y-5">
            <h2 className="font-bold text-[#111111] text-base">Booking Summary</h2>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label htmlFor="patient-name-field" className="block text-xs font-semibold text-[#374151] mb-1 uppercase tracking-wider">
                  Full Name *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#6b7280]">
                    <User className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    id="patient-name-field"
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full pl-9 pr-3 py-2 bg-white border border-[#e5e7eb] rounded-lg text-[#111111] text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#111111]"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="patient-phone-field" className="block text-xs font-semibold text-[#374151] mb-1 uppercase tracking-wider">
                  Mobile Phone *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#6b7280]">
                    <Phone className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    id="patient-phone-field"
                    type="tel"
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    placeholder="+919876500001"
                    className="w-full pl-9 pr-3 py-2 bg-white border border-[#e5e7eb] rounded-lg text-[#111111] text-xs sm:text-sm font-medium tabular-nums focus:outline-none focus:ring-2 focus:ring-[#111111]"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Breakdown box */}
            <div className="p-3.5 rounded-xl bg-white border border-[#e5e7eb] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#6b7280]">Mode:</span>
                <span className="font-semibold text-[#111111]">{appointmentType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6b7280]">Date:</span>
                <span className="font-semibold text-[#111111] tabular-nums">{selectedDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6b7280]">Time:</span>
                <span className="font-semibold text-[#111111] tabular-nums">
                  {selectedSlot ? selectedSlot.time : 'None chosen'}
                </span>
              </div>
              <div className="pt-2 border-t border-[#e5e7eb] flex justify-between font-bold text-sm">
                <span>Total Due:</span>
                <span className="text-[#111111] tabular-nums">₹500</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedSlot}
              className="w-full py-3 px-4 rounded-lg bg-[#111111] hover:bg-[#242424] disabled:bg-[#e5e7eb] disabled:text-[#9ca3af] text-white font-semibold text-xs transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none"
            >
              {submitting ? 'Confirming with Doctor…' : 'Confirm & Book Visit'}
            </button>

            <p className="text-[11px] text-[#6b7280] text-center">
              Automated Google Meet link & SMS alert sent upon confirmation.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
