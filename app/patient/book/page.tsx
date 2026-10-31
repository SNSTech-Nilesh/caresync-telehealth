'use client';

import React, { useState, useEffect } from 'react';
import {
  Video,
  Building2,
  Calendar,
  Clock,
  User,
  Phone,
  FileText,
  CheckCircle2,
  Sparkles,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';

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

  // Patient inputs
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('+919876500001');
  const [symptoms, setSymptoms] = useState('');

  // Booking states
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize date options on mount
  useEffect(() => {
    const opts: DateOption[] = [];
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];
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
  useEffect(() => {
    async function fetchSlots() {
      setLoadingSlots(true);
      setSelectedSlot(null);
      setError(null);
      try {
        const res = await fetch(`/api/appointments?slots=true&date=${selectedDate}&type=${appointmentType}`);
        const data = await res.json();
        if (data.slots) {
          setSlots(data.slots);
          // auto-select first available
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
          chiefComplaint: symptoms,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete booking');

      setConfirmedBooking(data.appointment);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      {/* Doctor Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-sky-600 to-indigo-600 text-white flex items-center justify-center font-bold text-2xl shadow-md">
            PS
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900">Dr. Priya Sharma, MD</h1>
              <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                Available Today
              </span>
            </div>
            <p className="text-sm font-medium text-slate-500 mt-0.5">
              Cardiology & General Physician • 12+ Years Exp
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Suite 204, CareSync Medical Hub, Indiranagar, Bengaluru
            </p>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-right sm:min-w-44">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Consultation Fee
          </span>
          <span className="text-2xl font-extrabold text-slate-900">₹500</span>
          <span className="text-xs text-slate-500 block mt-0.5">20 Minutes Visit</span>
        </div>
      </div>

      {confirmedBooking ? (
        /* Booking Confirmation Card */
        <div className="bg-white rounded-3xl p-8 border border-emerald-200 shadow-sm text-center max-w-2xl mx-auto animate-in fade-in zoom-in-95 duration-200">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <h2 className="text-2xl font-bold text-slate-900">Appointment Confirmed!</h2>
          <p className="text-slate-600 text-sm mt-1">
            An SMS confirmation has been triggered to <strong>{confirmedBooking.patient?.phoneNumber}</strong> and Dr. Priya Sharma.
          </p>

          <div className="mt-6 p-6 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">Visit Type:</span>
              <span className="font-semibold text-slate-900">{confirmedBooking.appointmentType}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">Scheduled Time:</span>
              <span className="font-semibold text-slate-900">
                {new Date(confirmedBooking.scheduledAt).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">Patient:</span>
              <span className="font-semibold text-slate-900">{confirmedBooking.patient?.name}</span>
            </div>

            {confirmedBooking.meetLink && (
              <div className="pt-3 border-t border-slate-200">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">
                  Google Meet Telehealth Room
                </span>
                <a
                  href={confirmedBooking.meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors shadow-sm"
                >
                  <Video className="w-4 h-4" />
                  <span>Join Google Meet Call</span>
                  <ExternalLink className="w-4 h-4 ml-1 opacity-80" />
                </a>
              </div>
            )}
          </div>

          <button
            onClick={() => setConfirmedBooking(null)}
            className="mt-6 text-sm text-sky-600 font-semibold hover:underline"
          >
            ← Book another consultation
          </button>
        </div>
      ) : (
        /* Main Booking Form */
        <form onSubmit={handleBooking} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-8">
            {/* 1. Visit Type Selector */}
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-3">
                1. Select Consultation Type
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Online Card */}
                <div
                  onClick={() => setAppointmentType('ONLINE')}
                  className={`p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                    appointmentType === 'ONLINE'
                      ? 'border-sky-600 bg-sky-50/50 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
                      <Video className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-sky-700 bg-sky-100 px-2.5 py-0.5 rounded-full">
                      Google Meet
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">Online Video Consultation</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Connect from home via high-definition Google Meet video call.
                  </p>
                </div>

                {/* In-Clinic Card */}
                <div
                  onClick={() => setAppointmentType('OFFLINE')}
                  className={`p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                    appointmentType === 'OFFLINE'
                      ? 'border-indigo-600 bg-indigo-50/50 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-indigo-700 bg-indigo-100 px-2.5 py-0.5 rounded-full">
                      In-Person
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">In-Clinic Visit</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Visit Dr. Sharma at Indiranagar CareSync Medical Plaza.
                  </p>
                </div>
              </div>
            </div>

            {/* 2. Date Selection Strip */}
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-3">
                2. Select Date
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {dateOptions.map((item) => (
                  <button
                    key={item.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(item.dateStr)}
                    className={`py-3 px-2 rounded-2xl border text-center transition-all ${
                      selectedDate === item.dateStr
                        ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <span className="block text-xs uppercase font-medium opacity-80">
                      {item.dayName}
                    </span>
                    <span className="block text-lg font-bold">{item.dayNumber}</span>
                    <span className="block text-[11px] opacity-80">{item.month}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Slot Picker */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-bold text-slate-900">
                  3. Available Time Slots
                </label>
                <span className="text-xs text-slate-500 font-medium">
                  {slots.filter((s) => s.available).length} open slots
                </span>
              </div>

              {loadingSlots ? (
                <div className="py-8 text-center text-sm text-slate-400">Loading open slots...</div>
              ) : slots.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center text-slate-500 text-sm">
                  No slots available on this date. Doctor may be off duty.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                  {slots.map((slot) => (
                    <button
                      key={slot.isoString}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setSelectedSlot(slot)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-semibold transition-all border ${
                        !slot.available
                          ? 'border-slate-100 bg-slate-100 text-slate-300 cursor-not-allowed line-through'
                          : selectedSlot?.isoString === slot.isoString
                          ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/50'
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
              <label className="block text-sm font-bold text-slate-900 mb-2">
                4. Reason for Visit / Symptoms
              </label>
              <textarea
                rows={3}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="e.g. Mild fever for 2 days, seasonal allergies, or routine heart checkup"
                className="w-full p-3.5 bg-white border border-slate-300 rounded-2xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {/* Right Sidebar: Patient Information & Final Action */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm h-fit space-y-6">
            <h3 className="font-bold text-slate-900 text-base">Patient Information</h3>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Full Name
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Rahul Verma"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Phone (India SMS Alerts)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    type="tel"
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    placeholder="+919876500001"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Booking Summary Box */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Visit Type:</span>
                <span className="font-semibold text-slate-900">{appointmentType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Selected Date:</span>
                <span className="font-semibold text-slate-900">{selectedDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Time Slot:</span>
                <span className="font-semibold text-sky-600">
                  {selectedSlot ? selectedSlot.time : 'None chosen'}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-sm">
                <span>Total Due:</span>
                <span className="text-slate-900">₹500</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedSlot}
              className="w-full py-3.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-white font-bold text-sm transition-all shadow-md shadow-sky-600/20"
            >
              {submitting ? 'Confirming with Doctor...' : 'Confirm & Book Visit'}
            </button>

            <p className="text-[11px] text-slate-400 text-center">
              ✓ Automated Google Meet link & SMS alert sent on confirmation.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
