'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Calendar,
  Stethoscope,
  ShieldCheck,
  User,
  LogOut,
  ChevronDown,
  LayoutDashboard,
  Settings,
  Sparkles,
  ArrowRight,
  UserPlus,
  LogIn,
} from 'lucide-react';
import { useAuth, openAuthModal } from '@/lib/hooks/use-auth';

export default function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isDoctor, logout } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isAuthPage = pathname === '/login' || pathname === '/signup';
  const isDoctorRoute = pathname.startsWith('/doctor');

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close dropdown on route change
  useEffect(() => {
    setDropdownOpen(false);
  }, [pathname]);

  const handleLogout = () => {
    logout();
    setDropdownOpen(false);
    if (pathname.startsWith('/doctor')) {
      router.push('/login?role=doctor');
    } else {
      router.push('/');
    }
  };

  // Helper to extract clean 2-letter initials (handles English & title prefixes)
  const getInitials = (name?: string) => {
    if (!name) return 'U';
    const clean = name.replace(/^Dr\.\s*/i, '').trim();
    const parts = clean.split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  };

  const displayName = user?.name || (isDoctor ? 'Dr. Priya Sharma, MD' : 'Patient');
  const firstName = displayName.replace(/^Dr\.\s*/i, '').split(' ')[0];

  // 1. MINIMAL AUTH HEADER (For /login and /signup pages)
  if (isAuthPage) {
    return (
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#e2e8f0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#0a0a0c] group focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none rounded-md p-1"
            aria-label="CareSync Home"
          >
            <div className="w-8 h-8 rounded-lg bg-[#0a0a0c] text-white flex items-center justify-center font-extrabold text-sm tracking-tight shadow-sm">
              CS
            </div>
            <div className="leading-tight">
              <span className="text-base font-extrabold tracking-tight text-[#0a0a0c]">
                CareSync
              </span>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#2563eb]">
                Telehealth
              </span>
            </div>
          </Link>

          <div>
            {pathname === '/login' ? (
              <div className="text-xs text-[#64748b] flex items-center gap-2">
                <span className="hidden sm:inline">New to CareSync?</span>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f8fafc] hover:bg-[#f1f5f9] text-[#0a0a0c] font-semibold text-xs border border-[#e2e8f0] transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                  <span>Create Account</span>
                </Link>
              </div>
            ) : (
              <div className="text-xs text-[#64748b] flex items-center gap-2">
                <span className="hidden sm:inline">Already registered?</span>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0a0a0c] hover:bg-[#1e293b] text-white font-semibold text-xs transition-colors shadow-2xs"
                >
                  <LogIn className="w-3.5 h-3.5 text-blue-400" />
                  <span>Sign In</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>
    );
  }

  // 2. STANDARD APP HEADER (No center pill clutter, clean role separation)
  return (
    <>
      {/* Top Micro Status Strip */}
      <div className="bg-white/60 backdrop-blur-md border-b border-white/70 text-[#334155] text-xs py-2 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-beacon" />
            <span className="font-bold text-[#0f172a]">Dr. Priya Sharma Clinic</span>
            <span className="text-[#94a3b8] hidden sm:inline">•</span>
            <span className="text-[#475569] hidden sm:inline">
              Indiranagar, Bengaluru & Online Google Meet Consultations
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium text-[#475569]">
            <span className="flex items-center gap-1 text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              <span>HIPAA & ABDM Verified</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Navigation Header - Organic Living Glass with blurred backdrop */}
      <header className="sticky top-0 z-40 bg-white/75 backdrop-blur-xl border-b border-white/80 shadow-[0_4px_24px_rgba(15,23,42,0.03)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Logo with Dynamic Portal Indicator */}
          <Link
            href={isDoctor ? '/doctor/dashboard' : '/'}
            className="flex items-center gap-2.5 text-[#0a0a0c] group focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none rounded-md p-1"
            aria-label="CareSync Home"
          >
            <div className="w-8 h-8 rounded-lg bg-[#0a0a0c] text-white flex items-center justify-center font-extrabold text-sm tracking-tight shadow-sm">
              CS
            </div>
            <div className="leading-tight">
              <span className="text-base font-extrabold tracking-tight text-[#0a0a0c]">
                CareSync
              </span>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#2563eb]">
                {isDoctor || isDoctorRoute ? 'Doctor Workspace' : 'Patient Portal'}
              </span>
            </div>
          </Link>

          {/* Right Action Cluster: Role-based navigation & Avatar */}
          <div className="flex items-center gap-3">
            {user ? (
              /* LOGGED IN: Cal.com Style Greeting, Nav Links & Avatar */
              <div className="flex items-center gap-3">
                {/* Doctor Flow Quick Links */}
                {isDoctor && (
                  <div className="hidden sm:flex items-center gap-2">
                    <Link
                      href="/doctor/dashboard"
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                        pathname === '/doctor/dashboard'
                          ? 'bg-[#0a0a0c] text-white'
                          : 'text-[#475569] hover:text-[#0a0a0c] hover:bg-slate-100'
                      }`}
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>Command Center</span>
                    </Link>

                    <Link
                      href="/doctor/profile"
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                        pathname === '/doctor/profile'
                          ? 'bg-[#0a0a0c] text-white'
                          : 'text-[#475569] hover:text-[#0a0a0c] hover:bg-slate-100'
                      }`}
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Profile & Settings</span>
                    </Link>
                  </div>
                )}

                {/* Patient Flow Quick Links */}
                {!isDoctor && (
                  <div className="flex items-center gap-3">
                    <Link
                      href="/#my-bookings"
                      className="px-3 py-1.5 text-xs font-semibold text-[#475569] hover:text-[#0a0a0c] hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                      <span>My Bookings</span>
                    </Link>
                  </div>
                )}

                {/* Circular Avatar with Dropdown */}
                <div className="relative" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((prev) => !prev)}
                    className="flex items-center gap-2 p-1 pl-1.5 pr-2 rounded-full border border-[#e2e8f0] hover:border-slate-400 bg-white hover:bg-[#f8fafc] transition-all shadow-2xs cursor-pointer group"
                    aria-expanded={dropdownOpen}
                    aria-label="User Account Menu"
                  >
                    <div className="relative w-8 h-8 rounded-full bg-[#0a0a0c] text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                      {getInitials(displayName)}
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                    </div>

                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#64748b] group-hover:text-[#0a0a0c] transition-transform ${
                        dropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* Dropdown Menu */}
                  {dropdownOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-[#e2e8f0] shadow-[0_16px_40px_-8px_rgba(0,0,0,0.12)] p-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                      {/* User Info Header */}
                      <div className="px-3 py-2.5 border-b border-[#f1f5f9] mb-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-[#0a0a0c] truncate">
                            {displayName}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isDoctor
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {isDoctor ? 'Doctor' : 'Patient'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#64748b] tabular-nums mt-0.5">
                          {user.phoneNumber}
                        </p>
                        {user.username && (
                          <p className="text-[11px] font-semibold text-[#2563eb] mt-0.5">
                            @{user.username}
                          </p>
                        )}
                      </div>

                      {/* Doctor Actions */}
                      {isDoctor && (
                        <>
                          <Link
                            href="/doctor/profile"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#334155] hover:text-[#0a0a0c] hover:bg-[#f8fafc] transition-colors"
                          >
                            <Settings className="w-4 h-4 text-blue-600" />
                            <span>Profile & Username</span>
                          </Link>
                          <Link
                            href="/doctor/dashboard"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#334155] hover:text-[#0a0a0c] hover:bg-[#f8fafc] transition-colors"
                          >
                            <LayoutDashboard className="w-4 h-4 text-emerald-600" />
                            <span>Command Center</span>
                          </Link>
                        </>
                      )}

                      {/* Patient Actions */}
                      {!isDoctor && (
                        <>
                          <Link
                            href="/#my-bookings"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#334155] hover:text-[#0a0a0c] hover:bg-[#f8fafc] transition-colors"
                          >
                            <Calendar className="w-4 h-4 text-emerald-600" />
                            <span>My Scheduled Appointments</span>
                          </Link>
                          <Link
                            href="/#book-slots"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#334155] hover:text-[#0a0a0c] hover:bg-[#f8fafc] transition-colors"
                          >
                            <Sparkles className="w-4 h-4 text-blue-600" />
                            <span>Book Consultation</span>
                          </Link>
                        </>
                      )}

                      <div className="my-1 border-t border-[#f1f5f9]" />

                      {/* Log Out */}
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 transition-colors text-left cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-rose-500" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* NOT LOGGED IN: High-Tech Glitch Action Cluster */
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openAuthModal('SIGNUP', 'PATIENT')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0a0a0c] bg-white hover:bg-slate-50 border border-[#cbd5e1] rounded-lg transition-all shadow-2xs active:scale-95 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                  <span>Create Account</span>
                </button>

                <button
                  type="button"
                  onClick={() => openAuthModal('LOGIN', 'PATIENT')}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-[#0a0a0c] hover:bg-[#1e293b] rounded-lg transition-all shadow-xs active:scale-95 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Sign In</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
