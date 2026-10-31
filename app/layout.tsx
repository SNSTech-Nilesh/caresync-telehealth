import type { Metadata } from 'next';
import Link from 'next/link';
import { Activity, Calendar, Stethoscope, MessageSquare, ShieldCheck, LogIn } from 'lucide-react';
import './globals.css';

export const metadata: Metadata = {
  title: 'CareSync | Telehealth & WhatsApp AI Clinic Platform',
  description: 'AI-automated patient booking with instant Google Meet teleconsultations and doctor command center.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {/* Top Announcement Bar */}
        <div className="bg-sky-900 text-sky-100 text-xs py-2 px-4 text-center font-medium flex items-center justify-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Non-Custodial Data Privacy • HIPAA/DISHA Architecture • Deployed on Azure</span>
        </div>

        {/* Main Navigation Header */}
        <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-3 group">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-600 to-cyan-500 flex items-center justify-center text-white shadow-md shadow-sky-500/20 group-hover:scale-105 transition-transform">
                <Activity className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xl font-bold tracking-tight text-slate-900">
                  Care<span className="text-sky-600">Sync</span>
                </span>
                <span className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Telehealth & Clinic AI
                </span>
              </div>
            </Link>

            {/* Navigation Links */}
            <nav className="hidden md:flex items-center gap-1">
              <Link
                href="/patient/book"
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-600 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition-colors"
              >
                <Calendar className="w-4 h-4" />
                <span>Book Appointment</span>
              </Link>

              <Link
                href="/doctor/dashboard"
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-600 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition-colors"
              >
                <Stethoscope className="w-4 h-4" />
                <span>Doctor Portal</span>
              </Link>

              <Link
                href="/simulator"
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
              >
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <span>WhatsApp AI Test</span>
              </Link>
            </nav>

            {/* Auth / Action */}
            <div className="flex items-center gap-3">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors shadow-sm"
              >
                <LogIn className="w-4 h-4" />
                <span>Phone Login</span>
              </Link>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1">{children}</main>

        {/* Footer */}
        <footer className="bg-white border-t border-slate-200 py-8 text-center text-sm text-slate-500">
          <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p>© 2026 CareSync Health Technologies. Non-custodial telemedicine infrastructure.</p>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span>Google Meet Automated</span>
              <span>•</span>
              <span>Fast2SMS / Gupshup India DLT</span>
              <span>•</span>
              <span>Gemini 2.5 Flash</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
