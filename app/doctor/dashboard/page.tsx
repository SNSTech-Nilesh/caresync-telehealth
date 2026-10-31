'use client';

import React, { useState, useEffect } from 'react';
import {
  Stethoscope,
  Video,
  Building2,
  Calendar,
  Clock,
  User,
  Phone,
  CheckCircle,
  ExternalLink,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Filter,
} from 'lucide-react';

interface AppointmentItem {
  id: string;
  appointmentType: 'ONLINE' | 'OFFLINE';
  scheduledAt: string;
  durationMinutes: number;
  status: string;
  meetLink: string | null;
  chiefComplaint: string | null;
  aiSymptomSummary: string | null;
  doctorNotes: string | null;
  source: string;
  patient: {
    id: string;
    name: string;
    phoneNumber: string;
  };
}

export default function DoctorDashboardPage() {
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [onlineEnabled, setOnlineEnabled] = useState(true);
  const [offlineEnabled, setOfflineEnabled] = useState(true);

  const fetchAppointments = async () => {
    try {
      const res = await fetch('/api/appointments');
      const data = await res.json();
      if (data.appointments) {
        setAppointments(data.appointments);
      }
    } catch (err) {
      console.error('Error loading appointments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

  const handleStatusUpdate = async (id: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setAppointments((prev) =>
          prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
        );
      }
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const filtered = appointments.filter((a) => {
    if (filterType === 'ONLINE') return a.appointmentType === 'ONLINE';
    if (filterType === 'OFFLINE') return a.appointmentType === 'OFFLINE';
    return true;
  });

  const onlineCount = appointments.filter((a) => a.appointmentType === 'ONLINE').length;
  const offlineCount = appointments.filter((a) => a.appointmentType === 'OFFLINE').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top Profile & Availability Bar */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-bold text-xl shadow-md">
            PS
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Dr. Priya Sharma, MD</h1>
            <p className="text-sm text-slate-500">
              Doctor Command Center • Private Clinic Database (Azure Postgres)
            </p>
          </div>
        </div>

        {/* Doctor Controls: Toggle Online & In-Clinic visits */}
        <div className="flex flex-wrap items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-200">
          <button
            onClick={() => setOnlineEnabled(!onlineEnabled)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              onlineEnabled
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-500 hover:text-slate-800'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>Online Consultations: {onlineEnabled ? 'ACTIVE' : 'PAUSED'}</span>
          </button>

          <button
            onClick={() => setOfflineEnabled(!offlineEnabled)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              offlineEnabled
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white text-slate-500 hover:text-slate-800'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>In-Clinic: {offlineEnabled ? 'ACTIVE' : 'PAUSED'}</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Total Appointments
          </span>
          <span className="text-3xl font-extrabold text-slate-900 mt-1 block">
            {appointments.length}
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Online (Google Meet)
          </span>
          <span className="text-3xl font-extrabold text-sky-600 mt-1 block">
            {onlineCount}
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            In-Clinic Visits
          </span>
          <span className="text-3xl font-extrabold text-indigo-600 mt-1 block">
            {offlineCount}
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Earnings (₹500 / visit)
          </span>
          <span className="text-3xl font-extrabold text-emerald-600 mt-1 block">
            ₹{appointments.length * 500}
          </span>
        </div>
      </div>

      {/* Appointments Live Queue Section */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Patient Consultation Queue</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live updates from Website & WhatsApp AI bookings
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(['ALL', 'ONLINE', 'OFFLINE'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setFilterType(t)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  filterType === t
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Appointments List */}
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-sm">Loading queue...</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-sm">
            No consultations scheduled in this category.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((appt) => {
              const isOnline = appt.appointmentType === 'ONLINE';
              const isCompleted = appt.status === 'COMPLETED';
              const dateObj = new Date(appt.scheduledAt);

              return (
                <div
                  key={appt.id}
                  className="p-6 hover:bg-slate-50/60 transition-colors flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6"
                >
                  {/* Left: Patient Info & Time */}
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold shrink-0 ${
                        isOnline
                          ? 'bg-sky-100 text-sky-700'
                          : 'bg-indigo-100 text-indigo-700'
                      }`}
                    >
                      {isOnline ? <Video className="w-5 h-5" /> : <Building2 className="w-5 h-5" />}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 text-base">{appt.patient.name}</h3>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            isOnline
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {appt.appointmentType}
                        </span>
                        <span className="text-xs text-slate-400">
                          via {appt.source === 'WHATSAPP' ? 'WhatsApp AI' : 'Web Portal'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                        <span className="flex items-center gap-1 font-semibold text-slate-700">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {dateObj.toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span>•</span>
                        <span>
                          {dateObj.toLocaleDateString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                        <span>•</span>
                        <span>Phone: {appt.patient.phoneNumber}</span>
                      </div>

                      {/* Complaint / AI summary */}
                      {appt.chiefComplaint && (
                        <div className="mt-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 max-w-xl">
                          <span className="font-semibold text-slate-800">Reason: </span>
                          {appt.chiefComplaint}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-end">
                    {/* Launch Google Meet Call Button */}
                    {isOnline && appt.meetLink && (
                      <a
                        href={appt.meetLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors shadow-sm"
                      >
                        <Video className="w-4 h-4" />
                        <span>Launch Google Meet</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                      </a>
                    )}

                    {/* Status Toggle Button */}
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200">
                        <CheckCircle className="w-4 h-4" />
                        <span>Completed</span>
                      </span>
                    ) : (
                      <button
                        onClick={() => handleStatusUpdate(appt.id, 'COMPLETED')}
                        className="px-3 py-2 rounded-xl border border-slate-200 hover:border-slate-300 text-slate-700 font-semibold text-xs bg-white transition-colors"
                      >
                        Mark Completed
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
