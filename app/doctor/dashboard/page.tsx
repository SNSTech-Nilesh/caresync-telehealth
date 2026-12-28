'use client';
import { errorMessage as toErrorMessage } from '@/lib/utils/errors';

import React, { useState, useEffect, useRef } from 'react';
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
  X,
  ChevronDown,
  Search,
  TrendingUp,
  Mic,
  Square,
} from 'lucide-react';
import AnimatedCounter from '@/components/animated-counter';

interface AppointmentItem {
  id: string;
  bookingCode?: string | null;
  appointmentType: 'ONLINE' | 'OFFLINE';
  scheduledAt: string;
  durationMinutes: number;
  status: string;
  tokenNumber?: number | null;
  checkedInAt?: string | null;
  meetLink: string | null;
  chiefComplaint: string | null;
  aiSymptomSummary: string | null;
  doctorNotes: string | null;
  bloodPressure?: string | null;
  heartRate?: string | null;
  oxygenSaturation?: string | null;
  bodyTemperature?: string | null;
  respiratoryRate?: string | null;
  height?: string | null;
  weight?: string | null;
  source: string;
  patient: {
    id: string;
    name: string;
    phoneNumber: string;
  };
  bookedForName?: string | null;
  relation?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
}

interface VitalsFormState {
  bloodPressure: string;
  heartRate: string;
  oxygenSaturation: string;
  bodyTemperature: string;
  respiratoryRate: string;
  height: string;
  weight: string;
}

const EMPTY_VITALS: VitalsFormState = {
  bloodPressure: '',
  heartRate: '',
  oxygenSaturation: '',
  bodyTemperature: '',
  respiratoryRate: '',
  height: '',
  weight: '',
};

const VITALS_FIELDS: Array<{ key: keyof VitalsFormState; label: string; placeholder: string }> = [
  { key: 'bloodPressure', label: 'Blood Pressure', placeholder: 'e.g. 120/80 mmHg' },
  { key: 'heartRate', label: 'Heart Rate', placeholder: 'e.g. 72 bpm' },
  { key: 'oxygenSaturation', label: 'Oxygen Saturation', placeholder: 'e.g. 98%' },
  { key: 'bodyTemperature', label: 'Body Temperature', placeholder: 'e.g. 98.6 °F' },
  { key: 'respiratoryRate', label: 'Respiratory Rate', placeholder: 'e.g. 16 /min' },
  { key: 'height', label: 'Height', placeholder: 'e.g. 172 cm' },
  { key: 'weight', label: 'Weight', placeholder: 'e.g. 68 kg' },
];

function VitalsInputsGrid({
  values,
  onChange,
  idPrefix,
}: {
  values: VitalsFormState;
  onChange: (next: VitalsFormState) => void;
  idPrefix: string;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {VITALS_FIELDS.map((field) => (
        <div key={field.key}>
          <label
            htmlFor={`${idPrefix}-${field.key}`}
            className="block text-[11px] font-bold uppercase tracking-wider text-[#0f172a] mb-1"
          >
            {field.label}
          </label>
          <input
            id={`${idPrefix}-${field.key}`}
            type="text"
            value={values[field.key]}
            onChange={(e) => onChange({ ...values, [field.key]: e.target.value })}
            placeholder={field.placeholder}
            className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-3 py-2 text-xs font-medium text-[#0a0a0c] focus:outline-none"
          />
        </div>
      ))}
    </div>
  );
}

export default function DoctorDashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [doctorProfileId, setDoctorProfileId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'SCHEDULED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const [filterDateRange, setFilterDateRange] = useState<'ALL' | 'TODAY' | 'UPCOMING'>('ALL');
  const [sortBy, setSortBy] = useState<'scheduledAt' | 'patient' | 'bookingCode' | 'appointmentType' | 'status' | 'tokenNumber'>('scheduledAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [onlineEnabled, setOnlineEnabled] = useState(true);
  const [offlineEnabled, setOfflineEnabled] = useState(true);

  // Check-In & Action Menu state
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const [checkInBanner, setCheckInBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Direct Patient Booking Modal (Doctor / Admin)
  const [showDirectBookModal, setShowDirectBookModal] = useState(false);
  const [directBookingFor, setDirectBookingFor] = useState<'SELF' | 'FAMILY'>('SELF');
  const [directPatientName, setDirectPatientName] = useState('');
  const [directBookedForName, setDirectBookedForName] = useState('');
  const [directRelation, setDirectRelation] = useState('Spouse');
  const [directGender, setDirectGender] = useState('');
  const [directDob, setDirectDob] = useState('');
  const [directPatientPhone, setDirectPatientPhone] = useState('');
  const [directProblem, setDirectProblem] = useState('');
  const [directVisitType, setDirectVisitType] = useState<'ONLINE' | 'OFFLINE'>('OFFLINE');
  const [todayDateStr, setTodayDateStr] = useState('');
  const [directDate, setDirectDate] = useState('');
  const [availableSlots, setAvailableSlots] = useState<Array<{ time: string; isoString: string; available: boolean }>>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlotIso, setSelectedSlotIso] = useState('');
  const [bookingDirect, setBookingDirect] = useState(false);
  const [directBookError, setDirectBookError] = useState<string | null>(null);
  const [directBookSuccess, setDirectBookSuccess] = useState<string | null>(null);
  const [directVitals, setDirectVitals] = useState<VitalsFormState>(EMPTY_VITALS);
  const [directCheckInNow, setDirectCheckInNow] = useState(false);

  // Basic Information (Vitals) Modal
  const [selectedApptForVitals, setSelectedApptForVitals] = useState<AppointmentItem | null>(null);
  const [vitalsForm, setVitalsForm] = useState<VitalsFormState>(EMPTY_VITALS);
  const [savingVitals, setSavingVitals] = useState(false);
  const [vitalsSuccess, setVitalsSuccess] = useState(false);

  // Strict role separation: Protect Doctor Dashboard from patients / unauthenticated guests
  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'DOCTOR')) {
      router.replace('/login?role=doctor');
    }
  }, [user, authLoading, router]);

  // Clinical Notes & Prescription Modal + AI Meet Summarizer
  const [selectedApptForNote, setSelectedApptForNote] = useState<AppointmentItem | null>(null);
  const [clinicalNoteInput, setClinicalNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSuccess, setNoteSuccess] = useState(false);
  const [showMeetSummarizer, setShowMeetSummarizer] = useState(false);
  const [meetTranscriptInput, setMeetTranscriptInput] = useState('');
  const [meetAudioFile, setMeetAudioFile] = useState<File | null>(null);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [summarizingMeet, setSummarizingMeet] = useState(false);
  const [meetSummarizeError, setMeetSummarizeError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const fetchAppointments = async () => {
    setLoading(true);
    try {
      // Resolve doctor profile to query strictly THAT doctor's appointments
      let docId = user?.doctorId;
      let profileData: { id?: string; isOnlineEnabled?: boolean; isOfflineEnabled?: boolean } | null = null;
      if (user?.id) {
        const profRes = await fetch(`/api/doctor/profile?userId=${user.id}`);
        const profJson = await profRes.json();
        profileData = profJson.profile;
        docId = docId || profileData?.id;
      }
      if (!profileData) {
        const profRes = await fetch('/api/doctor/profile');
        const profJson = await profRes.json();
        profileData = profJson.profile;
        docId = docId || profileData?.id;
      }

      if (profileData) {
        setOnlineEnabled(Boolean(profileData.isOnlineEnabled));
        setOfflineEnabled(Boolean(profileData.isOfflineEnabled));
      }
      if (docId) setDoctorProfileId(docId);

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
    const today = new Date().toLocaleDateString('en-CA');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
    setTodayDateStr(today);
    setDirectDate((prev) => prev || today);
  }, []);

  useEffect(() => {
    if (user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
      fetchAppointments();
    }
  }, [user]);

  useEffect(() => {
    if (!showDirectBookModal || !directDate) return;
    let active = true;
    const loadSlots = async () => {
      setLoadingSlots(true);
      setAvailableSlots([]);
      setSelectedSlotIso('');
      setDirectBookError(null);
      try {
        const params = new URLSearchParams({
          slots: 'true',
          date: directDate,
          type: directVisitType,
        });
        if (doctorProfileId) params.set('doctorId', doctorProfileId);
        const res = await fetch(`/api/appointments?${params.toString()}`);
        const data = await res.json();
        if (active && res.ok && Array.isArray(data.slots)) {
          setAvailableSlots(data.slots);
        }
      } catch (err) {
        console.error('Error loading slots:', err);
        if (active) setAvailableSlots([]);
      } finally {
        if (active) setLoadingSlots(false);
      }
    };
    loadSlots();
    return () => {
      active = false;
    };
  }, [showDirectBookModal, directDate, directVisitType, doctorProfileId]);

  const handleDirectBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directPatientName.trim() || !directPatientPhone.trim() || !selectedSlotIso) {
      setDirectBookError('Please enter patient name, phone number, and select an available slot.');
      return;
    }

    setBookingDirect(true);
    setDirectBookError(null);
    setDirectBookSuccess(null);

    const normalizedPhone = directPatientPhone.trim().startsWith('+')
      ? directPatientPhone.trim()
      : `+91${directPatientPhone.replace(/\D/g, '').slice(-10)}`;

    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientName: directPatientName.trim(),
          bookedForName:
            directBookingFor === 'FAMILY'
              ? directBookedForName.trim() || directPatientName.trim()
              : directPatientName.trim(),
          relation: directBookingFor === 'FAMILY' ? directRelation : 'Self',
          gender: directGender || undefined,
          dateOfBirth: directDob || undefined,
          patientPhone: normalizedPhone,
          chiefComplaint: directProblem.trim() || 'Direct clinic booking',
          appointmentType: directVisitType,
          scheduledAt: selectedSlotIso,
          doctorId: doctorProfileId,
          source: 'DOCTOR_ADMIN',
          checkInNow: directVisitType === 'OFFLINE' && directCheckInNow,
          bloodPressure: directVitals.bloodPressure.trim() || undefined,
          heartRate: directVitals.heartRate.trim() || undefined,
          oxygenSaturation: directVitals.oxygenSaturation.trim() || undefined,
          bodyTemperature: directVitals.bodyTemperature.trim() || undefined,
          respiratoryRate: directVitals.respiratoryRate.trim() || undefined,
          height: directVitals.height.trim() || undefined,
          weight: directVitals.weight.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setDirectBookError(data.error || 'Could not book this slot.');
        return;
      }

      const code = data.appointment?.bookingCode ? ` (Booking ID: ${data.appointment.bookingCode})` : '';
      const tokenText = data.appointment?.tokenNumber ? ` • Token #${data.appointment.tokenNumber}` : '';
      setDirectBookSuccess(`Booked for ${directBookingFor === 'FAMILY' && directBookedForName.trim() ? directBookedForName.trim() : directPatientName.trim()}${code}${tokenText}!`);
      setDirectBookingFor('SELF');
      setDirectPatientName('');
      setDirectBookedForName('');
      setDirectGender('');
      setDirectDob('');
      setDirectPatientPhone('');
      setDirectProblem('');
      setDirectVitals(EMPTY_VITALS);
      setDirectCheckInNow(false);
      setSelectedSlotIso('');
      await fetchAppointments();
      setTimeout(() => {
        setShowDirectBookModal(false);
        setDirectBookSuccess(null);
      }, 900);
    } catch (err) {
      console.error('Direct booking failed:', err);
      setDirectBookError('Network error while booking slot.');
    } finally {
      setBookingDirect(false);
    }
  };

  const handleStatusUpdate = async (id: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (res.ok) {
        setAppointments((prev) =>
          prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
        );
        if (newStatus === 'COMPLETED') {
          setCheckInBanner({
            type: 'success',
            text: data.whatsappNotified
              ? 'Appointment marked completed and summary sent to patient on WhatsApp.'
              : 'Appointment marked completed.',
          });
        }
      }
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const openClinicalNoteModal = (appt: AppointmentItem, openSummarizer = false) => {
    setSelectedApptForNote(appt);
    setClinicalNoteInput(appt.doctorNotes || '');
    setShowMeetSummarizer(openSummarizer);
    setMeetTranscriptInput('');
    setMeetAudioFile(null);
    setMeetSummarizeError(null);
    setNoteSuccess(false);
  };

  const handleStartRecording = async () => {
    setMeetSummarizeError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const recordedFile = new File([blob], `meet-recording-${Date.now()}.webm`, {
          type: blob.type || 'audio/webm',
        });
        setMeetAudioFile(recordedFile);
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingAudio(true);
    } catch (err: unknown) {
      setMeetSummarizeError(toErrorMessage(err, 'Microphone access denied or unavailable.'));
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecordingAudio(false);
  };

  const handleFetchAndSummarizeMeet = async () => {
    if (!selectedApptForNote) return;

    setSummarizingMeet(true);
    setMeetSummarizeError(null);

    try {
      const res = await fetch(`/api/appointments/${selectedApptForNote.id}/summarize-meet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fetchFromMeet: true }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMeetSummarizeError(data.error || 'Could not fetch Google Meet transcript.');
        return;
      }

      setClinicalNoteInput(data.summary);
      setShowMeetSummarizer(false);
    } catch (err: unknown) {
      setMeetSummarizeError(toErrorMessage(err, 'Network error while fetching Meet transcript.'));
    } finally {
      setSummarizingMeet(false);
    }
  };

  const handleGenerateMeetSummary = async () => {
    if (!selectedApptForNote) return;
    if (!meetTranscriptInput.trim() && !meetAudioFile) {
      setMeetSummarizeError('Paste the Google Meet transcript or upload/record audio first.');
      return;
    }

    setSummarizingMeet(true);
    setMeetSummarizeError(null);

    try {
      let res: Response;
      if (meetAudioFile) {
        const formData = new FormData();
        formData.append('audio', meetAudioFile);
        if (meetTranscriptInput.trim()) {
          formData.append('transcript', meetTranscriptInput.trim());
        }
        res = await fetch(`/api/appointments/${selectedApptForNote.id}/summarize-meet`, {
          method: 'POST',
          body: formData,
        });
      } else {
        res = await fetch(`/api/appointments/${selectedApptForNote.id}/summarize-meet`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript: meetTranscriptInput.trim() }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setMeetSummarizeError(data.error || 'Failed to summarize conversation.');
        return;
      }

      setClinicalNoteInput(data.summary);
      setShowMeetSummarizer(false);
    } catch (err: unknown) {
      setMeetSummarizeError(toErrorMessage(err, 'Network error while summarizing.'));
    } finally {
      setSummarizingMeet(false);
    }
  };

  const saveClinicalNote = async (markCompleted = false) => {
    if (!selectedApptForNote || !clinicalNoteInput.trim()) return;

    setSavingNote(true);
    setNoteSuccess(false);

    try {
      const payload: Record<string, unknown> = {
        doctorNotes: clinicalNoteInput,
      };
      if (markCompleted) {
        payload.status = 'COMPLETED';
      }

      const res = await fetch(`/api/appointments/${selectedApptForNote.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === selectedApptForNote.id
              ? {
                ...a,
                doctorNotes: clinicalNoteInput,
                status: markCompleted ? 'COMPLETED' : a.status,
              }
              : a
          )
        );
        if (markCompleted) {
          setCheckInBanner({
            type: 'success',
            text: data.whatsappNotified
              ? 'Consultation completed and summary sent to patient via WhatsApp & Portal.'
              : 'Consultation completed and summary shared on Patient Portal.',
          });
        }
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

  const handleSaveClinicalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveClinicalNote(false);
  };

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApptForVitals) return;

    setSavingVitals(true);
    setVitalsSuccess(false);

    const payload = {
      bloodPressure: vitalsForm.bloodPressure.trim() || null,
      heartRate: vitalsForm.heartRate.trim() || null,
      oxygenSaturation: vitalsForm.oxygenSaturation.trim() || null,
      bodyTemperature: vitalsForm.bodyTemperature.trim() || null,
      respiratoryRate: vitalsForm.respiratoryRate.trim() || null,
      height: vitalsForm.height.trim() || null,
      weight: vitalsForm.weight.trim() || null,
    };

    try {
      const res = await fetch(`/api/appointments/${selectedApptForVitals.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setAppointments((prev) =>
          prev.map((a) => (a.id === selectedApptForVitals.id ? { ...a, ...payload } : a))
        );
        setVitalsSuccess(true);
        setTimeout(() => {
          setSelectedApptForVitals(null);
          setVitalsSuccess(false);
        }, 900);
      }
    } catch (err) {
      console.error('Failed to save basic info:', err);
    } finally {
      setSavingVitals(false);
    }
  };

  const handleToggleAvailability = async (mode: 'ONLINE' | 'OFFLINE') => {
    const nextOnline = mode === 'ONLINE' ? !onlineEnabled : onlineEnabled;
    const nextOffline = mode === 'OFFLINE' ? !offlineEnabled : offlineEnabled;

    if (mode === 'ONLINE') setOnlineEnabled(nextOnline);
    if (mode === 'OFFLINE') setOfflineEnabled(nextOffline);

    try {
      const res = await fetch('/api/doctor/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: doctorProfileId,
          userId: user?.id,
          isOnlineEnabled: nextOnline,
          isOfflineEnabled: nextOffline,
        }),
      });
      if (!res.ok) {
        // Revert if failed
        if (mode === 'ONLINE') setOnlineEnabled(!nextOnline);
        if (mode === 'OFFLINE') setOfflineEnabled(!nextOffline);
      }
    } catch (err) {
      console.error('Failed to update availability:', err);
      if (mode === 'ONLINE') setOnlineEnabled(!nextOnline);
      if (mode === 'OFFLINE') setOfflineEnabled(!nextOffline);
    }
  };

  const handleCheckIn = async ({ appointmentId, bookingCode }: { appointmentId?: string; bookingCode?: string }) => {
    const key = appointmentId || bookingCode || 'code';
    setCheckingInId(key);
    setCheckInBanner(null);

    try {
      const res = await fetch('/api/appointments/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentId, bookingCode }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setCheckInBanner({ type: 'error', text: data.error || 'Could not check in patient.' });
        return;
      }

      const issuedToken = data.appointment?.tokenNumber;
      const patientName = data.appointment?.patient?.name || 'Patient';
      setCheckInBanner({
        type: 'success',
        text: `${patientName} checked in! Issued Token #${issuedToken}.`,
      });
      await fetchAppointments();
    } catch (err) {
      console.error('Check-in error:', err);
      setCheckInBanner({ type: 'error', text: 'Network error while checking in.' });
    } finally {
      setCheckingInId(null);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
    setCurrentPage(1);
  }, [searchQuery, filterType, filterStatus, filterDateRange, pageSize]);

  const handleSortColumn = (
    col: 'scheduledAt' | 'patient' | 'bookingCode' | 'appointmentType' | 'status' | 'tokenNumber'
  ) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const filtered = appointments
    .filter((a) => {
      if (searchQuery.trim()) {
        const q = searchQuery.trim().replace(/^#/, '').toLowerCase();
        const nameMatch = (a.patient?.name || '').toLowerCase().includes(q);
        const bookedForMatch = (a.bookedForName || '').toLowerCase().includes(q);
        const phoneMatch = (a.patient?.phoneNumber || '').toLowerCase().includes(q);
        const codeMatch = (a.bookingCode || a.id.slice(0, 7)).toLowerCase().includes(q);
        if (!nameMatch && !bookedForMatch && !phoneMatch && !codeMatch) return false;
      }
      if (filterType !== 'ALL' && a.appointmentType !== filterType) return false;
      if (filterStatus !== 'ALL' && a.status !== filterStatus) return false;
      if (filterDateRange !== 'ALL' && todayDateStr) {
        const apptDate = new Date(a.scheduledAt).toLocaleDateString('en-CA');
        if (filterDateRange === 'TODAY' && apptDate !== todayDateStr) return false;
        if (filterDateRange === 'UPCOMING' && apptDate < todayDateStr) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'patient') {
        const na = (a.bookedForName || a.patient?.name || '').toLowerCase();
        const nb = (b.bookedForName || b.patient?.name || '').toLowerCase();
        return na.localeCompare(nb) * dir;
      }
      if (sortBy === 'bookingCode') {
        const ca = (a.bookingCode || a.id.slice(0, 7)).toUpperCase();
        const cb = (b.bookingCode || b.id.slice(0, 7)).toUpperCase();
        return ca.localeCompare(cb) * dir;
      }
      if (sortBy === 'appointmentType') {
        return a.appointmentType.localeCompare(b.appointmentType) * dir;
      }
      if (sortBy === 'status') {
        return a.status.localeCompare(b.status) * dir;
      }
      if (sortBy === 'tokenNumber') {
        return ((a.tokenNumber ?? 999999) - (b.tokenNumber ?? 999999)) * dir;
      }
      // scheduledAt
      return (new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()) * dir;
    });

  const totalRows = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAppointments = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const activeFilters: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (searchQuery.trim()) {
    activeFilters.push({
      key: 'search',
      label: `Search: "${searchQuery.trim()}"`,
      onRemove: () => setSearchQuery(''),
    });
  }
  if (filterType !== 'ALL') {
    activeFilters.push({
      key: 'type',
      label: `Visit: ${filterType === 'ONLINE' ? 'Online Video' : 'In-Clinic'}`,
      onRemove: () => setFilterType('ALL'),
    });
  }
  if (filterStatus !== 'ALL') {
    const statusLabels: Record<string, string> = {
      SCHEDULED: 'Scheduled',
      CHECKED_IN: 'Checked In',
      COMPLETED: 'Completed',
      CANCELLED: 'Cancelled',
    };
    activeFilters.push({
      key: 'status',
      label: `Status: ${statusLabels[filterStatus] || filterStatus}`,
      onRemove: () => setFilterStatus('ALL'),
    });
  }
  if (filterDateRange !== 'ALL') {
    activeFilters.push({
      key: 'date',
      label: `Date: ${filterDateRange === 'TODAY' ? 'Today' : 'Upcoming'}`,
      onRemove: () => setFilterDateRange('ALL'),
    });
  }

  const clearAllFilters = () => {
    setSearchQuery('');
    setFilterType('ALL');
    setFilterStatus('ALL');
    setFilterDateRange('ALL');
  };

  const onlineCount = appointments.filter((a) => a.appointmentType === 'ONLINE').length;
  const offlineCount = appointments.filter((a) => a.appointmentType === 'OFFLINE').length;
  const activeCount = appointments.filter((a) => a.status !== 'CANCELLED').length;
  const totalRevenue = activeCount * 500;

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 py-6 space-y-6">
      {/* Hero Section: Doctor Clinical Consultation Suite - Organic Living Glass */}
      <div className="organic-glass-card rounded-3xl p-6 sm:p-8 border border-white/90 shadow-[0_12px_40px_rgba(15,23,42,0.06)] flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#0f172a] text-white flex items-center justify-center font-black text-xl shadow-sm shrink-0">
            PS
          </div>
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-[#0f172a] tracking-tight">
              Dr. Priya Sharma, MD
            </h1>
            <p className="text-xs text-[#0f172a]">
              Preventive Cardiology & Internal Medicine • Indiranagar Hub Suite 204
            </p>
          </div>
        </div>

        {/* Doctor Availability Controls - Clean and Direct */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleToggleAvailability('ONLINE')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer shadow-2xs ${onlineEnabled
              ? 'bg-[#0f172a] text-white border-[#0f172a]'
              : 'bg-white/80 text-[#0f172a] border-white/90 hover:bg-white'
              }`}
          >
            <Video className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>Online Video: {onlineEnabled ? 'ACTIVE' : 'PAUSED'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleToggleAvailability('OFFLINE')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer shadow-2xs ${offlineEnabled
              ? 'bg-[#0f172a] text-white border-[#0f172a]'
              : 'bg-white/80 text-[#0f172a] border-white/90 hover:bg-white'
              }`}
          >
            <Building2 className="w-3.5 h-3.5 text-neutral-300" aria-hidden="true" />
            <span>In-Clinic: {offlineEnabled ? 'ACTIVE' : 'PAUSED'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDirectBookError(null);
              setDirectBookSuccess(null);
              setShowDirectBookModal(true);
            }}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer shadow-2xs"
          >
            <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Book Patient Slot</span>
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
          <span className="text-[11px] font-bold text-[#0f172a] uppercase tracking-wider block">
            Total Consultations
          </span>
          <span className="text-3xl font-black text-[#0f172a] mt-2 block tabular-nums">
            <AnimatedCounter value={appointments.length} />
          </span>
        </div>

        <div className="bg-white/75 p-5 rounded-2xl border border-white/90 shadow-2xs backdrop-blur-md">
          <span className="text-[11px] font-bold text-[#0f172a] uppercase tracking-wider block">
            Google Meet Video
          </span>
          <span className="text-3xl font-black text-[#0f172a] mt-2 block tabular-nums">
            <AnimatedCounter value={onlineCount} />
          </span>
        </div>

        <div className="bg-white/75 p-5 rounded-2xl border border-white/90 shadow-2xs backdrop-blur-md">
          <span className="text-[11px] font-bold text-[#0f172a] uppercase tracking-wider block">
            In-Clinic Visits
          </span>
          <span className="text-3xl font-black text-[#0f172a] mt-2 block tabular-nums">
            <AnimatedCounter value={offlineCount} />
          </span>
        </div>

        <div className="bg-white/75 p-5 rounded-2xl border border-white/90 shadow-2xs backdrop-blur-md">
          <span className="text-[11px] font-bold text-[#0f172a] uppercase tracking-wider block">
            Gross Consult Revenue
          </span>
          <span className="text-3xl font-black text-[#0f172a] mt-2 block tabular-nums">
            <AnimatedCounter value={totalRevenue} prefix="₹" />
          </span>
        </div>
      </div>

      {/* Appointments Live Queue Section - Organic Living Glass */}
      <div className="organic-glass-card rounded-3xl border border-white/90 shadow-[0_16px_48px_rgba(15,23,42,0.06)]">
        {/* Table Toolbar */}
        <div className="p-6 border-b border-white/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-[#0f172a] tracking-tight">
              Patient Consultation Queue
            </h2>
            <p className="text-xs text-[#0f172a] mt-0.5">
              Scheduled clinical visits for Dr. Priya Sharma
            </p>
          </div>

          {/* Search + Date Toggle + Filter Dropdown */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, phone, or Booking ID…"
                aria-label="Search patient by name, phone number, or Booking ID"
                className="w-60 bg-white border border-slate-200 focus:border-[#0f172a] rounded-xl pl-8 pr-7 py-1.5 text-xs font-medium text-[#0f172a] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* All Bookings / Today Quick Toggle */}
            <div className="flex items-center bg-slate-100 border border-slate-200 rounded-xl p-0.5">
              {([
                { id: 'ALL', label: 'All Bookings' },
                { id: 'TODAY', label: 'Today' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterDateRange(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${filterDateRange === tab.id
                    ? 'bg-[#0f172a] text-white shadow-2xs'
                    : 'text-[#0f172a] hover:text-black'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Filter Icon + Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowFilterDropdown((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer shadow-2xs ${activeFilters.length > 0
                  ? 'bg-[#0f172a] text-white border-[#0f172a]'
                  : 'bg-white text-[#0f172a] border-slate-200 hover:bg-slate-50'
                  }`}
              >
                <Filter className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Filters</span>
                {activeFilters.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold">
                    {activeFilters.length}
                  </span>
                )}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFilterDropdown ? 'rotate-180' : ''}`} />
              </button>

              {showFilterDropdown && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-slate-200 shadow-xl p-4 z-30 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-extrabold text-[#0f172a]">Filter Consultations</span>
                    {activeFilters.length > 0 && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Reset all
                      </button>
                    )}
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Visit Type
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['ALL', 'ONLINE', 'OFFLINE'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setFilterType(t)}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${filterType === t
                            ? 'bg-[#0f172a] text-white border-[#0f172a]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                          {t === 'ALL' ? 'All' : t === 'ONLINE' ? 'Online' : 'In-Clinic'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Status
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([
                        { id: 'ALL', label: 'All Statuses' },
                        { id: 'CHECKED_IN', label: 'Checked In' },
                        { id: 'SCHEDULED', label: 'Scheduled' },
                        { id: 'COMPLETED', label: 'Completed' },
                        { id: 'CANCELLED', label: 'Cancelled' },
                      ] as const).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setFilterStatus(s.id)}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border text-left cursor-pointer ${filterStatus === s.id
                            ? 'bg-[#0f172a] text-white border-[#0f172a]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Schedule Date
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        { id: 'ALL', label: 'All Dates' },
                        { id: 'TODAY', label: 'Today' },
                        { id: 'UPCOMING', label: 'Upcoming' },
                      ] as const).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setFilterDateRange(d.id)}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${filterDateRange === d.id
                            ? 'bg-[#0f172a] text-white border-[#0f172a]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowFilterDropdown(false)}
                    className="w-full py-2 rounded-xl bg-[#0f172a] text-white text-xs font-bold cursor-pointer hover:bg-[#1e293b]"
                  >
                    Apply Filters
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Applied Filter Chips */}
        {activeFilters.length > 0 && (
          <div className="px-6 py-3 bg-slate-50/80 border-b border-slate-200/70 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
              Active Filters:
            </span>
            {activeFilters.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-300 text-xs font-bold text-[#0f172a] shadow-2xs"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  className="p-0.5 rounded-full hover:bg-slate-200 text-slate-500 hover:text-[#0f172a] cursor-pointer"
                  aria-label={`Remove ${chip.label} filter`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {activeFilters.length > 1 && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-bold text-rose-600 hover:underline ml-1 cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>
        )}

        {checkInBanner && (
          <div
            className={`mx-6 mt-4 px-4 py-2.5 rounded-xl text-xs font-semibold border ${checkInBanner.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
          >
            {checkInBanner.text}
          </div>
        )}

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
          <div>
            <div className="overflow-x-auto border-t border-slate-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-[#0f172a] select-none">
                    <th className="py-2.5 pl-5 pr-3 border-r border-b border-slate-200">
                      <button
                        type="button"
                        onClick={() => handleSortColumn('patient')}
                        className="inline-flex items-center gap-1 hover:text-[#0f172a] cursor-pointer"
                      >
                        <span>Patient</span>
                        <span className="text-[10px] text-[#0f172a]">
                          {sortBy === 'patient' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-slate-200 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortColumn('bookingCode')}
                        className="inline-flex items-center gap-1 hover:text-[#0f172a] cursor-pointer"
                      >
                        <span>Booking ID</span>
                        <span className="text-[10px] text-[#0f172a]">
                          {sortBy === 'bookingCode' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-slate-200 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortColumn('scheduledAt')}
                        className="inline-flex items-center gap-1 hover:text-[#0f172a] cursor-pointer"
                      >
                        <span>Date &amp; Time</span>
                        <span className="text-[10px] text-[#0f172a]">
                          {sortBy === 'scheduledAt' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-slate-200 whitespace-nowrap">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSortColumn('appointmentType')}
                          className="inline-flex items-center gap-1 hover:text-[#0f172a] cursor-pointer"
                        >
                          <span>Visit</span>
                          <span className="text-[10px] text-[#0f172a]">
                            {sortBy === 'appointmentType' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                          </span>
                        </button>
                        <select
                          aria-label="Filter by visit type"
                          value={filterType}
                          onChange={(e) => setFilterType(e.target.value as 'ALL' | 'ONLINE' | 'OFFLINE')}
                          className="text-[10px] font-semibold bg-white border border-slate-200 rounded px-1.5 py-0.5 text-[#0f172a] normal-case focus:outline-none cursor-pointer"
                        >
                          <option value="ALL">All</option>
                          <option value="ONLINE">Online</option>
                          <option value="OFFLINE">In-Clinic</option>
                        </select>
                      </div>
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-slate-200 whitespace-nowrap">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSortColumn('status')}
                          className="inline-flex items-center gap-1 hover:text-[#0f172a] cursor-pointer"
                        >
                          <span>Status</span>
                          <span className="text-[10px] text-[#0f172a]">
                            {sortBy === 'status' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                          </span>
                        </button>
                        <select
                          aria-label="Filter by status"
                          value={filterStatus}
                          onChange={(e) =>
                            setFilterStatus(
                              e.target.value as 'ALL' | 'SCHEDULED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED'
                            )
                          }
                          className="text-[10px] font-semibold bg-white border border-slate-200 rounded px-1.5 py-0.5 text-[#0f172a] normal-case focus:outline-none cursor-pointer"
                        >
                          <option value="ALL">All</option>
                          <option value="SCHEDULED">Scheduled</option>
                          <option value="CHECKED_IN">Checked In</option>
                          <option value="COMPLETED">Completed</option>
                          <option value="CANCELLED">Cancelled</option>
                        </select>
                      </div>
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-slate-200 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortColumn('tokenNumber')}
                        className="inline-flex items-center gap-1 hover:text-[#0f172a] cursor-pointer"
                      >
                        <span>Token</span>
                        <span className="text-[10px] text-[#0f172a]">
                          {sortBy === 'tokenNumber' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-slate-200">
                      Reason &amp; Clinical
                    </th>
                    <th className="py-2.5 pl-3 pr-5 border-b border-slate-200 text-right whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="text-xs bg-white">
                  {paginatedAppointments.map((appt) => {
                    const isOnline = appt.appointmentType === 'ONLINE';
                    const isCompleted = appt.status === 'COMPLETED';
                    const dateObj = new Date(appt.scheduledAt);
                    const bookingIdDisplay = appt.bookingCode || appt.id.slice(0, 7).toUpperCase();
                    const vitalsSummary = [
                      appt.bloodPressure && `Blood Pressure: ${appt.bloodPressure}`,
                      appt.heartRate && `Heart Rate: ${appt.heartRate}`,
                      appt.oxygenSaturation && `Oxygen Saturation: ${appt.oxygenSaturation}`,
                      appt.bodyTemperature && `Temperature: ${appt.bodyTemperature}`,
                      appt.respiratoryRate && `Respiratory Rate: ${appt.respiratoryRate}`,
                      appt.height && `Height: ${appt.height}`,
                      appt.weight && `Weight: ${appt.weight}`,
                    ].filter(Boolean);

                    return (
                      <tr key={appt.id} className="hover:bg-slate-50/90 transition-colors align-middle">
                        {/* Patient */}
                        <td className="py-3 pl-5 pr-3 border-r border-b border-slate-200 whitespace-nowrap">
                          <div className="font-bold text-[13px] text-[#0f172a]">
                            {appt.bookedForName || appt.patient?.name}
                          </div>
                          <div className="text-[11px] text-[#0f172a] tabular-nums mt-0.5">
                            {appt.patient?.phoneNumber}
                            {appt.gender ? ` · ${appt.gender}` : ''}
                            {appt.dateOfBirth ? ` · DOB: ${appt.dateOfBirth}` : ''}
                          </div>
                        </td>

                        {/* Booking ID */}
                        <td className="py-3 px-3 border-r border-b border-slate-200 whitespace-nowrap">
                          <span className="text-[11px] font-mono font-semibold text-[#0f172a] bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            #{bookingIdDisplay}
                          </span>
                        </td>

                        {/* Date & Time */}
                        <td className="py-3 px-3 border-r border-b border-slate-200 whitespace-nowrap tabular-nums">
                          <div className="font-semibold text-[#0f172a]">
                            {dateObj.toLocaleString('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </div>
                          <div className="text-[11px] text-[#0f172a]">
                            {appt.durationMinutes} mins
                          </div>
                        </td>

                        {/* Visit */}
                        <td className="py-3 px-3 border-r border-b border-slate-200 whitespace-nowrap">
                          <span className="text-xs font-medium text-[#0f172a]">
                            {isOnline ? 'Online Meet' : 'In-Clinic'}
                          </span>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-3 border-r border-b border-slate-200 whitespace-nowrap">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded ${isCompleted
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : appt.status === 'CHECKED_IN'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : appt.status === 'CANCELLED'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}
                          >
                            {appt.status === 'CHECKED_IN'
                              ? 'Checked In'
                              : appt.status.charAt(0) + appt.status.slice(1).toLowerCase()}
                          </span>
                        </td>

                        {/* Token */}
                        <td className="py-3 px-3 border-r border-b border-slate-200 whitespace-nowrap">
                          {appt.tokenNumber ? (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500 text-white">
                              #{appt.tokenNumber}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        {/* Reason & Clinical */}
                        <td className="py-3 px-3 border-r border-b border-slate-200 max-w-xs">
                          {appt.chiefComplaint ? (
                            <div className="text-[#0f172a] line-clamp-2">{appt.chiefComplaint}</div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                          {vitalsSummary.length > 0 && (
                            <div className="text-[11px] text-emerald-800 mt-0.5 line-clamp-1">
                              <span className="font-semibold">Vitals:</span> {vitalsSummary.join(' · ')}
                            </div>
                          )}
                          {appt.doctorNotes && (
                            <div className="text-[11px] text-blue-800 mt-0.5 line-clamp-1">
                              <span className="font-semibold">Notes:</span> {appt.doctorNotes}
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3 pl-3 pr-5 border-b border-slate-200 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-2 relative">
                            {isOnline && appt.meetLink && !isCompleted && appt.status !== 'CANCELLED' && (
                              <a
                                href={appt.meetLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] transition-colors"
                              >
                                <Video className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Join Meet</span>
                              </a>
                            )}

                            {!isOnline && appt.status === 'SCHEDULED' && (
                              <button
                                type="button"
                                disabled={checkingInId === appt.id}
                                onClick={() => handleCheckIn({ appointmentId: appt.id })}
                                className="py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {checkingInId === appt.id ? 'Issuing…' : 'Check In'}
                              </button>
                            )}

                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenActionMenuId((prev) => (prev === appt.id ? null : appt.id))
                                }
                                className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[#0f172a] font-semibold text-[11px] transition-colors cursor-pointer"
                              >
                                <span>Actions</span>
                                <ChevronDown
                                  className={`w-3.5 h-3.5 transition-transform ${openActionMenuId === appt.id ? 'rotate-180' : ''
                                    }`}
                                />
                              </button>

                              {openActionMenuId === appt.id && (
                                <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-30 text-left">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      setSelectedApptForVitals(appt);
                                      setVitalsForm({
                                        bloodPressure: appt.bloodPressure || '',
                                        heartRate: appt.heartRate || '',
                                        oxygenSaturation: appt.oxygenSaturation || '',
                                        bodyTemperature: appt.bodyTemperature || '',
                                        respiratoryRate: appt.respiratoryRate || '',
                                        height: appt.height || '',
                                        weight: appt.weight || '',
                                      });
                                      setVitalsSuccess(false);
                                    }}
                                    className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Activity className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                    <span>{vitalsSummary.length > 0 ? 'Edit Basic Info' : 'Add Basic Info'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      openClinicalNoteModal(appt, true);
                                    }}
                                    className="w-full text-left px-3.5 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Sparkles className="w-3.5 h-3.5 text-violet-600" aria-hidden="true" />
                                    <span>Summarize Meet (AI)</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      openClinicalNoteModal(appt, false);
                                    }}
                                    className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                                    <span>{appt.doctorNotes ? 'Edit Clinical Notes' : 'Add Clinical Notes'}</span>
                                  </button>

                                  {!isCompleted && appt.status !== 'CANCELLED' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        handleStatusUpdate(appt.id, 'COMPLETED');
                                      }}
                                      className="w-full text-left px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer border-t border-slate-100 mt-1 pt-2"
                                    >
                                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                      <span>Mark Completed</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Supabase-style Pagination Footer */}
            <div className="px-5 py-3 bg-slate-50/90 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#0f172a] rounded-b-3xl">
              <div className="flex items-center gap-3">
                <span className="tabular-nums">
                  Showing{' '}
                  <strong className="text-[#0f172a]">
                    {(safePage - 1) * pageSize + 1}
                  </strong>
                  –
                  <strong className="text-[#0f172a]">
                    {Math.min(safePage * pageSize, totalRows)}
                  </strong>{' '}
                  of <strong className="text-[#0f172a]">{totalRows}</strong> rows
                </span>
                <label className="flex items-center gap-1.5">
                  <span>Rows:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-[#0f172a] focus:outline-none cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0f172a] hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <span className="tabular-nums font-semibold text-[#0f172a] px-2">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0f172a] hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Clinical Note & AI Meet Summarizer Modal */}
      {selectedApptForNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-xl w-full border border-[#e2e8f0] shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
              <div>
                <h3 className="font-extrabold text-base text-[#0a0a0c]">
                  Clinical Notes & Meet Summary
                </h3>
                <p className="text-xs text-[#64748b]">
                  Patient: {selectedApptForNote.bookedForName || selectedApptForNote.patient?.name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMeetSummarizer((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${showMeetSummarizer
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                    }`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showMeetSummarizer ? 'Hide AI Summarizer' : 'Summarize Meet'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleStopRecording();
                    setSelectedApptForNote(null);
                  }}
                  className="p-1 rounded-lg hover:bg-slate-100 text-[#64748b] cursor-pointer"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>
            </div>

            {showMeetSummarizer && (
              <div className="rounded-2xl bg-violet-50/60 border border-violet-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-violet-950 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-violet-600" aria-hidden="true" />
                    AI Google Meet Conversation Summarizer
                  </span>
                  <span className="text-[11px] text-violet-800 font-medium">
                    Google Meet Conversation
                  </span>
                </div>

                {selectedApptForNote.meetLink && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-violet-200 rounded-xl p-3">
                    <div className="text-[11px] text-[#0f172a]">
                      <span className="font-bold block">Fetch directly from joined Google Meet</span>
                      <span className="text-slate-600">
                        Pulls spoken transcript from the Meet room &amp; summarizes it.
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={summarizingMeet}
                      onClick={handleFetchAndSummarizeMeet}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {summarizingMeet ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Fetching…</span>
                        </>
                      ) : (
                        <>
                          <Video className="w-3.5 h-3.5" />
                          <span>Fetch Meet &amp; Summarize</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                <textarea
                  rows={3}
                  value={meetTranscriptInput}
                  onChange={(e) => setMeetTranscriptInput(e.target.value)}
                  placeholder="Or paste Google Meet captions / conversation notes here…"
                  className="w-full bg-white border border-violet-200 focus:border-violet-500 rounded-xl p-3 text-xs text-[#0a0a0c] focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {!isRecordingAudio ? (
                      <button
                        type="button"
                        onClick={handleStartRecording}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-violet-200 hover:bg-violet-100/60 text-xs font-semibold text-violet-900 cursor-pointer"
                      >
                        <Mic className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                        <span>Record Conversation</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStopRecording}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer animate-pulse"
                      >
                        <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                        <span>Stop Recording</span>
                      </button>
                    )}

                    {meetAudioFile && (
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Audio recorded ({Math.round(meetAudioFile.size / 1024)} KB)
                      </span>
                    )}

                    {meetAudioFile && (
                      <button
                        type="button"
                        onClick={() => setMeetAudioFile(null)}
                        className="text-[11px] font-semibold text-slate-600 hover:text-rose-600 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={summarizingMeet || (!meetTranscriptInput.trim() && !meetAudioFile)}
                    onClick={handleGenerateMeetSummary}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-40"
                  >
                    {summarizingMeet ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Summarizing…</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Summarize Notes / Mic</span>
                      </>
                    )}
                  </button>
                </div>

                {meetSummarizeError && (
                  <p className="text-xs font-medium text-rose-600">{meetSummarizeError}</p>
                )}
              </div>
            )}

            <form onSubmit={handleSaveClinicalNote} className="space-y-4">
              <textarea
                rows={7}
                required
                value={clinicalNoteInput}
                onChange={(e) => setClinicalNoteInput(e.target.value)}
                placeholder="Document clinical diagnosis, prescriptions, advice, and follow-up guidance (or generate above from Google Meet)…"
                className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-2xl p-4 text-xs sm:text-sm text-[#0a0a0c] focus:outline-none transition-colors"
              />

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    handleStopRecording();
                    setSelectedApptForNote(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-[#e2e8f0] text-xs font-semibold text-[#64748b] hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={savingNote}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#0a0a0c] bg-white hover:bg-slate-50 text-[#0a0a0c] font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingNote ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : noteSuccess ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Saved!</span>
                    </>
                  ) : (
                    <>
                      <FileText className="w-3.5 h-3.5" />
                      <span>Save Draft</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={savingNote || !clinicalNoteInput.trim()}
                  onClick={() => saveClinicalNote(true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Save &amp; Send to Patient</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Direct Patient Booking Modal (Doctor / Admin) */}
      {showDirectBookModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-[#e2e8f0] space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
              <div>
                <h3 className="font-extrabold text-base text-[#0a0a0c]">
                  Book Slot for Patient
                </h3>
                <p className="text-xs text-[#64748b]">
                  Create a direct clinic or video appointment from live available slots.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDirectBookModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-[#64748b] cursor-pointer"
                aria-label="Close direct booking modal"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleDirectBooking} className="space-y-4">
              <div className="flex items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="text-xs font-bold text-slate-700">Who is this booking for?</span>
                <div className="flex items-center gap-1.5">
                  {(['SELF', 'FAMILY'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDirectBookingFor(mode)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${directBookingFor === mode
                        ? 'bg-[#0f172a] text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                        }`}
                    >
                      {mode === 'SELF' ? 'Patient Self' : 'Family Member'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="direct-patient-name"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                  >
                    Patient Name
                  </label>
                  <input
                    id="direct-patient-name"
                    type="text"
                    required
                    value={directPatientName}
                    onChange={(e) => setDirectPatientName(e.target.value)}
                    placeholder="e.g. Nilesh Gaur"
                    className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#0a0a0c] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="direct-patient-phone"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                  >
                    Phone Number
                  </label>
                  <input
                    id="direct-patient-phone"
                    type="tel"
                    required
                    value={directPatientPhone}
                    onChange={(e) => setDirectPatientPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#0a0a0c] focus:outline-none"
                  />
                </div>
              </div>

              {directBookingFor === 'FAMILY' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3 rounded-xl bg-blue-50/60 border border-blue-200">
                  <div>
                    <label
                      htmlFor="direct-booked-for-name"
                      className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                    >
                      Family Member Name *
                    </label>
                    <input
                      id="direct-booked-for-name"
                      type="text"
                      required
                      value={directBookedForName}
                      onChange={(e) => setDirectBookedForName(e.target.value)}
                      placeholder="e.g. Aarav Gaur"
                      className="w-full bg-white border border-[#e2e8f0] focus:border-[#0a0a0c] rounded-xl px-3.5 py-2 text-sm font-medium text-[#0a0a0c] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="direct-relation"
                      className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                    >
                      Relation
                    </label>
                    <select
                      id="direct-relation"
                      value={directRelation}
                      onChange={(e) => setDirectRelation(e.target.value)}
                      className="w-full bg-white border border-[#e2e8f0] focus:border-[#0a0a0c] rounded-xl px-3.5 py-2 text-sm font-medium text-[#0a0a0c] focus:outline-none"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="direct-gender"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                  >
                    Gender (Optional)
                  </label>
                  <select
                    id="direct-gender"
                    value={directGender}
                    onChange={(e) => setDirectGender(e.target.value)}
                    className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#0a0a0c] focus:outline-none"
                  >
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="direct-dob"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                  >
                    Date of Birth (Optional)
                  </label>
                  <input
                    id="direct-dob"
                    type="date"
                    value={directDob}
                    onChange={(e) => setDirectDob(e.target.value)}
                    className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#0a0a0c] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="direct-patient-problem"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                >
                  Problems / Chief Complaint
                </label>
                <textarea
                  id="direct-patient-problem"
                  rows={2}
                  value={directProblem}
                  onChange={(e) => setDirectProblem(e.target.value)}
                  placeholder="Describe symptoms or reason for consultation…"
                  className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl p-3 text-sm text-[#0a0a0c] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="direct-visit-date"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-1.5"
                  >
                    Date
                  </label>
                  <input
                    id="direct-visit-date"
                    type="date"
                    required
                    value={directDate}
                    min={todayDateStr || undefined}
                    onChange={(e) => setDirectDate(e.target.value)}
                    className="w-full bg-[#f8fafc] border border-[#e2e8f0] focus:border-[#0a0a0c] focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#0a0a0c] focus:outline-none"
                  />
                </div>

                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-1.5">
                    Visit Type
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['OFFLINE', 'ONLINE'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setDirectVisitType(type)}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${directVisitType === type
                          ? 'bg-[#0f172a] text-white border-[#0f172a]'
                          : 'bg-[#f8fafc] text-slate-600 border-[#e2e8f0] hover:bg-slate-100'
                          }`}
                      >
                        {type === 'OFFLINE' ? 'In-Clinic' : 'Online'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-2">
                  Slot Timing
                </span>
                {loadingSlots ? (
                  <div className="py-6 text-center text-xs text-[#64748b]">
                    <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1" />
                    Loading available slots…
                  </div>
                ) : availableSlots.length === 0 ? (
                  <div className="py-4 px-3 rounded-xl bg-slate-50 border border-[#e2e8f0] text-xs text-[#64748b] text-center">
                    No slots configured for this date / visit type.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto pr-1">
                    {availableSlots.map((slot) => {
                      const isSelected = selectedSlotIso === slot.isoString;
                      return (
                        <button
                          key={slot.isoString}
                          type="button"
                          disabled={!slot.available}
                          onClick={() => setSelectedSlotIso(slot.isoString)}
                          className={`py-2 px-2 rounded-xl text-xs font-bold border transition-colors ${!slot.available
                            ? 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
                            : isSelected
                              ? 'bg-emerald-600 text-white border-emerald-600 cursor-pointer'
                              : 'bg-white text-[#0f172a] border-[#e2e8f0] hover:border-[#0f172a] cursor-pointer'
                            }`}
                        >
                          {slot.time}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {directVisitType === 'OFFLINE' && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={directCheckInNow}
                    onChange={(e) => setDirectCheckInNow(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span className="text-xs font-bold text-amber-900">
                    Patient has arrived — Check in immediately & issue Token #
                  </span>
                </label>
              )}

              <div className="pt-2 border-t border-[#f1f5f9] space-y-2.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                  Basic Information / Vitals (Optional)
                </span>
                <VitalsInputsGrid
                  values={directVitals}
                  onChange={setDirectVitals}
                  idPrefix="direct-vitals"
                />
              </div>

              {directBookError && (
                <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {directBookError}
                </p>
              )}

              {directBookSuccess && (
                <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                  {directBookSuccess}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDirectBookModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#e2e8f0] text-xs font-semibold text-[#64748b] hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={bookingDirect || !selectedSlotIso}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {bookingDirect ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Booking…</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Confirm Booking</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Basic Information (Patient Vitals) Modal */}
      {selectedApptForVitals && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-[#e2e8f0] space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
              <div>
                <h3 className="font-extrabold text-base text-[#0a0a0c]">
                  Basic Information (Vitals)
                </h3>
                <p className="text-xs text-[#64748b]">
                  Patient: {selectedApptForVitals.patient?.name} • Booking ID:{' '}
                  <span className="font-mono font-bold text-[#0f172a]">
                    {selectedApptForVitals.bookingCode || selectedApptForVitals.id.slice(0, 7).toUpperCase()}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApptForVitals(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-[#64748b] cursor-pointer"
                aria-label="Close basic information modal"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVitals} className="space-y-4">
              <VitalsInputsGrid
                values={vitalsForm}
                onChange={setVitalsForm}
                idPrefix="modal-vitals"
              />

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedApptForVitals(null)}
                  className="px-4 py-2 rounded-xl border border-[#e2e8f0] text-xs font-semibold text-[#64748b] hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={savingVitals}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-bold text-xs transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {savingVitals ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : vitalsSuccess ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Saved!</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Save Basic Info</span>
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
