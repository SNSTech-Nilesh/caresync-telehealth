import Link from 'next/link';
import {
  Calendar,
  Video,
  Building2,
  MessageSquare,
  Shield,
  Clock,
  Sparkles,
  ArrowRight,
  PhoneCall,
} from 'lucide-react';

export default function HomePage() {
  return (
    <div className="relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-sky-100/60 via-transparent to-transparent pointer-events-none -z-10" />

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-sky-100 text-sky-800 text-xs font-semibold mb-6 shadow-sm">
          <Sparkles className="w-3.5 h-3.5 text-sky-600" />
          <span>Next-Gen Telehealth + WhatsApp AI Booking Automation</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 max-w-4xl mx-auto leading-tight">
          Smarter Clinic Bookings for{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-600 to-cyan-600">
            Doctors & Patients
          </span>
        </h1>

        <p className="mt-6 text-lg sm:text-xl text-slate-600 max-w-2xl mx-auto">
          Patients book via WhatsApp AI or Web in seconds. Doctors control online & offline schedules,
          with automated Google Meet links and instant SMS alerts.
        </p>

        {/* CTA Cards Grid */}
        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto text-left">
          {/* Card 1: Patient Booking */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center mb-4">
                <Calendar className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Patient Booking</h2>
              <p className="mt-2 text-sm text-slate-600">
                Schedule an <strong>Online Video Visit</strong> (with instant Google Meet) or an{' '}
                <strong>In-Clinic Visit</strong> with Dr. Priya Sharma.
              </p>
            </div>
            <Link
              href="/patient/book"
              className="mt-6 inline-flex items-center justify-between w-full px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-medium text-sm transition-colors"
            >
              <span>Book Appointment</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Card 2: Doctor Command Center */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <Video className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Doctor Portal</h2>
              <p className="mt-2 text-sm text-slate-600">
                View today&apos;s patient queue, 1-click launch Google Meet, update clinical notes, and toggle
                working slot availability.
              </p>
            </div>
            <Link
              href="/doctor/dashboard"
              className="mt-6 inline-flex items-center justify-between w-full px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm transition-colors"
            >
              <span>Doctor Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Card 3: WhatsApp AI Bot Simulator */}
          <div className="bg-gradient-to-br from-emerald-900 to-teal-950 p-6 rounded-2xl text-white shadow-lg shadow-emerald-950/20 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center mb-4">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-white">WhatsApp AI Test</h2>
                <span className="text-[10px] uppercase font-bold tracking-wider bg-emerald-400 text-emerald-950 px-2 py-0.5 rounded-full">
                  Interactive
                </span>
              </div>
              <p className="mt-2 text-sm text-emerald-100/80">
                Experience the patient booking conversation right in your browser. Powered by Gemini with
                live tool calling.
              </p>
            </div>
            <Link
              href="/simulator"
              className="mt-6 inline-flex items-center justify-between w-full px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-bold text-sm transition-colors"
            >
              <span>Open Chat Simulator</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Feature Highlights Banner */}
        <div className="mt-16 pt-12 border-t border-slate-200/80 grid grid-cols-2 md:grid-cols-4 gap-6 text-left">
          <div className="flex items-start gap-3">
            <Video className="w-5 h-5 text-sky-600 mt-1 shrink-0" />
            <div>
              <h3 className="font-semibold text-slate-900 text-sm">Automated Google Meet</h3>
              <p className="text-xs text-slate-500 mt-0.5">Auto-generated links for every online visit.</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <PhoneCall className="w-5 h-5 text-sky-600 mt-1 shrink-0" />
            <div>
              <h3 className="font-semibold text-slate-900 text-sm">India SMS Alerts</h3>
              <p className="text-xs text-slate-500 mt-0.5">Instant SMS to both Doctor and Patient.</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-sky-600 mt-1 shrink-0" />
            <div>
              <h3 className="font-semibold text-slate-900 text-sm">Real-Time Sync</h3>
              <p className="text-xs text-slate-500 mt-0.5">WhatsApp and Web share the exact same calendar.</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-emerald-600 mt-1 shrink-0" />
            <div>
              <h3 className="font-semibold text-slate-900 text-sm">Doctor Owns All Data</h3>
              <p className="text-xs text-slate-500 mt-0.5">Isolated Azure Postgres with zero platform custody.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
