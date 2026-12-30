'use client';

import Link from 'next/link';
import Logo from '@/components/logo';
import { openAuthDialog, useAuth } from '@/lib/hooks/use-auth';

export default function SiteHeader() {
  const { user, loading, logout } = useAuth();
  const staffHome = user?.role === 'DOCTOR' ? '/doctor/dashboard' : user?.role === 'RECEPTIONIST' ? '/reception' : user?.role === 'CHEMIST' ? '/chemist' : user?.role === 'LAB' ? '/lab' : null;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
        <Link href="/" aria-label="CareSync home">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 text-sm" aria-label="Main">
          {[
            ['doctor', 'Doctor'],
            ['fees', 'Fees'],
            ['clinic', 'Clinic'],
          ].map(([id, label]) => (
            <Link key={id} href={`/#${id}`} className="btn btn-quiet max-md:hidden">
              {label}
            </Link>
          ))}
          {user?.role === 'PATIENT' ? (
            <Link href="/bookings" className="btn btn-quiet">
              Bookings
            </Link>
          ) : null}
          {staffHome ? (
            <Link href={staffHome} className="btn btn-quiet">
              Go to work screen
            </Link>
          ) : null}
          {/* While the session loads, hold the slot so the links do not jump when it fills. */}
          {loading ? (
            <span className="btn btn-quiet invisible" aria-hidden="true">
              Sign in
            </span>
          ) : user ? (
            <button type="button" className="btn btn-quiet" onClick={logout}>
              Sign out
            </button>
          ) : (
            <button type="button" className="btn btn-quiet" onClick={() => openAuthDialog()}>
              Sign in
            </button>
          )}
          <Link href="/#book" className={`btn btn-primary ml-2 max-[359px]:ml-0 ${user ? 'max-sm:hidden' : ''}`}>
            Book a visit
          </Link>
        </nav>
      </div>
    </header>
  );
}
