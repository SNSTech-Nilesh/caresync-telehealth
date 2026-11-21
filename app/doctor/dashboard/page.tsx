'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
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
  RefreshCw,
  ArrowLeft,
  Activity,
  Check,
  ShieldCheck,
  FileText,
  AlertTriangle,
  Send,
  PlusCircle,
  XCircle,
  TrendingUp,
} from 'lucide-react';
import AnimatedCounter from '@/components/animated-counter';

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
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [onlineEnabled, setOnlineEnabled] = useState(true);
  const [offlineEnabled, setOfflineEnabled] = useState(true);

  // Strict role separation: Protect Doctor Dashboard from patients / unauthenticated guests
  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'DOCTOR')) {
      router.replace('/login?role=doctor');
    }
  }, [user, authLoading, router]);

  // Clinical Notes & Prescription Modal
  const [selectedApptForNote, setSelectedApptForNote] = useState<AppointmentItem | null>(null);
  const [clinicalNoteInput, setClinicalNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSuccess, setNoteSuccess] = useState(false);

  const fetchAppointments = async () => {
    setLoading(true);
    try {
      // Resolve doctor profile to query strictly THAT doctor's appointments
      const profRes = await fetch('/api/doctor/profile');
      const profData = await profRes.json();
      const docId = profData.profile?.id;

      const res = await fetch(`/api/appointments${docId ? `?doctorId=${docId}` : ''}`);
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

  const handleSaveClinicalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApptForNote) return;

    setSavingNote(true);
    setNoteSuccess(false);

    try {
      const res = await fetch(`/api/appointments/${selectedApptForNote.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctorNotes: clinicalNoteInput,
          status: 'COMPLETED',
        }),
      });

      if (res.ok) {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === selectedApptForNote.id
              ? { ...a, doctorNotes: clinicalNoteInput, status: 'COMPLETED' }
              : a
          )
        );
        setNoteSuccess(true);
        setTimeout(() => {
          setSelectedApptForNote(null);
          setNoteSuccess(false);
          setClinicalNoteInput('');
        }, 1200);
      }
    } catch (err) {
      console.error('Failed to save clinical note:', err);
    } finally {
      setSavingNote(false);
    }
  };

  const filtered = appointments.filter((a) => {
    if (filterType === 'ONLINE') return a.appointmentType === 'ONLINE';
    if (filterType === 'OFFLINE') return a.appointmentType === 'OFFLINE';
    return true;
  });

  const onlineCount = appointments.filter((a) => a.appointmentType === 'ONLINE').length;
  const offlineCount = appointments.filter((a) => a.appointmentType === 'OFFLINE').length;
  const activeCount = appointments.filter((a) => a.status !== 'CANCELLED').length;
  const totalRevenue = activeCount * 500;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
      {/* Top Breadcrumb & Clean Practice Masthead */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <span className="font-bold text-[#0f172a]">Physician Workspace</span>
          <span>/</span>
          <span>Consultation Command Center</span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-beacon" />
          <span className="font-bold text-[#0f172a]">Dr. Priya Sharma Clinic</span>
        </div>
      </div>

      {/* Hero Section: Doctor Clinical Consultation Suite - Organic Living Glass */}
      <div className="organic-glass-card rounded-3xl p-6 sm:p-8 border border-white/90 shadow-[0_12px_40px_rgba(15,23,42,0.06)] flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#0f172a] text-white flex items-center justify-center font-black text-xl shadow-sm shrink-0">
            PS
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-black text-[#0f172a] tracking-tight">
                Dr. Priya Sharma, MD
              </h1>
              <span className="text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full shadow-2xs">
                Practice Active
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Preventive Cardiology & Internal Medicine • Indiranagar Hub Suite 204
            </p>
          </div>
        </div>

        {/* Doctor Availability Controls - Clean and Direct */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setOnlineEnabled(!onlineEnabled)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer shadow-2xs ${
              onlineEnabled
                ? 'bg-[#0f172a] text-white border-[#0f172a]'
                : 'bg-white/80 text-slate-600 border-white/90 hover:bg-white'
            }`}
          >
            <Video className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>Online Video: {onlineEnabled ? 'ACTIVE' : 'PAUSED'}</span>
          </button>

          <button
            type="button"
            onClick={() => setOfflineEnabled(!offlineEnabled)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer shadow-2xs ${
              offlineEnabled
                ? 'bg-[#0f172a] text-white border-[#0f172a]'
                : 'bg-white/80 text-slate-600 border-white/90 hover:bg-white'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-neutral-300" aria-hidden="true" />
            <span>In-Clinic: {offlineEnabled ? 'ACTIVE' : 'PAUSED'}</span>
          </button>

          <button
            type="button"
            onClick={fetchAppointments}
            className="p-2.5 rounded-xl bg-white/80 hover:bg-white border border-white/90 text-[#0f172a] transition-colors cursor-pointer shadow-2xs"
            aria-label="Refresh consultation queue"
            title="Refresh queue"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Metrics Row - Clean, Minimal Numbers without Dummy Subheadings */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/75 p-5 rounded-2xl border border-white/90 shadow-2xs backdrop-blur-md">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Total Consultations
          </span>
          <span className="text-3xl font-black text-[#0f172a] mt-2 block tabular-nums">
            <AnimatedCounter value={appointments.length} />
          </span>
        </div>

        <div className="bg-white/75 p-5 rounded-2xl border border-white/90 shadow-2xs backdrop-blur-md">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Google Meet Video
          </span>
          <span className="text-3xl font-black text-[#0f172a] mt-2 block tabular-nums">
            <AnimatedCounter value={onlineCount} />
          </span>
        </div>

        <div className="bg-white/75 p-5 rounded-2xl border border-white/90 shadow-2xs backdrop-blur-md">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            In-Clinic Visits
          </span>
          <span className="text-3xl font-black text-[#0f172a] mt-2 block tabular-nums">
            <AnimatedCounter value={offlineCount} />
          </span>
        </div>

        <div className="bg-white/75 p-5 rounded-2xl border border-white/90 shadow-2xs backdrop-blur-md">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Gross Consult Revenue
          </span>
          <span className="text-3xl font-black text-[#0f172a] mt-2 block tabular-nums">
            <AnimatedCounter value={totalRevenue} prefix="₹" />
          </span>
        </div>
      </div>

      {/* Appointments Live Queue Section - Organic Living Glass */}
      <div className="organic-glass-card rounded-3xl border border-white/90 shadow-[0_16px_48px_rgba(15,23,42,0.06)] overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-6 border-b border-white/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-[#0f172a] tracking-tight">
              Patient Consultation Queue
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Scheduled clinical visits for Dr. Priya Sharma
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center bg-white/70 border border-white/90 rounded-xl p-1 shadow-2xs backdrop-blur-md">
            {(['ALL', 'ONLINE', 'OFFLINE'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  filterType === t
                    ? 'bg-[#0f172a] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-[#0f172a]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Appointments List */}
        {loading ? (
          <div className="py-20 text-center text-[#64748b] text-xs">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#0a0a0c]" aria-hidden="true" />
            <span>Loading consultation queue…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-20 text-center text-[#64748b] text-xs">
            No consultations found in this category.
          </div>
        ) : (
          <div className="divide-y divide-[#e2e8f0]">
            {filtered.map((appt) => {
              const isOnline = appt.appointmentType === 'ONLINE';
              const isCompleted = appt.status === 'COMPLETED';
              const dateObj = new Date(appt.scheduledAt);

              return (
                <div
                  key={appt.id}
                  className="p-6 hover:bg-[#f8fafc] transition-colors flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6"
                >
                  {/* Left: Patient Details & Medical Notes */}
                  <div className="space-y-3 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold ${
                          isOnline
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-neutral-100 text-neutral-800 border border-neutral-300'
                        }`}
                      >
                        {isOnline ? (
                          <Video className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{isOnline ? 'Online Google Meet' : 'In-Clinic Physical Visit'}</span>
                      </span>

                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                          isCompleted
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : appt.status === 'CANCELLED'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {appt.status}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-extrabold text-[#0a0a0c]">
                        {appt.patient?.name}
                      </h3>
                      <div className="flex items-center gap-4 text-xs text-[#64748b] mt-1 tabular-nums">
                        <span className="flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{appt.patient?.phoneNumber}</span>
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {dateObj.toLocaleString('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </span>
                        </span>
                        <span>•</span>
                        <span>{appt.durationMinutes} mins</span>
                      </div>
                    </div>

                    {appt.chiefComplaint && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700">
                        <span className="font-bold text-slate-900 block mb-0.5">
                          Patient Chief Complaint:
                        </span>
                        <span>{appt.chiefComplaint}</span>
                      </div>
                    )}

                    {appt.doctorNotes && (
                      <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900">
                        <span className="font-bold block mb-0.5">Physician Clinical Notes:</span>
                        <span>{appt.doctorNotes}</span>
                      </div>
                    )}
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-wrap lg:flex-col items-stretch gap-2 shrink-0 w-full lg:w-48">
                    {isOnline && appt.meetLink && (
                      <a
                        href={appt.meetLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shadow-2xs"
                      >
                        <Video className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Join Google Meet</span>
                        <ExternalLink className="w-3 h-3 opacity-80" aria-hidden="true" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedApptForNote(appt);
                        setClinicalNoteInput(appt.doctorNotes || '');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-[#cbd5e1] text-[#0a0a0c] font-bold text-xs transition-colors shadow-2xs cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                      <span>{appt.doctorNotes ? 'Edit Notes' : 'Add Clinical Notes'}</span>
                    </button>

                    {!isCompleted && appt.status !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => handleStatusUpdate(appt.id, 'COMPLETED')}
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-3.5 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        <span>Mark Completed</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Clinical Note Modal */}
      {selectedApptForNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full border border-[#e2e8f0] shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
              <div>
                <h3 className="font-extrabold text-base text-[#0a0a0c]">
                  Clinical Notes & Prescription
                </h3>
                <p className="text-xs text-[#64748b]">
                  Patient: {selectedApptForNote.patient?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApptForNote(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-[#64748b] cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveClinicalNote} className="space-y-4">
              <textarea
                rows={5}
                required
                value={clinicalNoteInput}
                onChange={(e) => setClinicalNoteInput(e.target.value)}
                placeholder="Document clinical diagnosis, blood pressure readings, medication prescriptions, and follow-up guidance…"
                className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-2xl p-4 text-xs sm:text-sm text-[#0a0a0c] focus:outline-none transition-colors"
              />

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedApptForNote(null)}
                  className="px-4 py-2 rounded-xl border border-[#e2e8f0] text-xs font-semibold text-[#64748b] hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={savingNote}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {savingNote ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : noteSuccess ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Saved!</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Save Clinical Notes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
