'use client';

import Loader from '@/components/loader';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarDays, FlaskConical, IndianRupee, IdCard, LogOut, Pill, ReceiptText, Settings, Store, UserRound, Users, Tags, Building2, type LucideIcon } from 'lucide-react';
import LeadCount from '@/components/reception/lead-count';
import Logo from '@/components/logo';
import OtherSignIns from '@/components/other-sign-ins';
import PhoneAuth from '@/components/phone-auth';
import { useAuth } from '@/lib/hooks/use-auth';

type NavItem = { href: string; label: string; icon: LucideIcon };

const DOCTOR_NAV: NavItem[] = [
  { href: '/doctor/dashboard', label: 'Today', icon: CalendarDays },
  { href: '/doctor/patients', label: 'Patients', icon: Users },
  { href: '/doctor/earnings', label: 'Earnings', icon: IndianRupee },
  { href: '/doctor/staff', label: 'Staff', icon: IdCard },
  { href: '/doctor/profile', label: 'Profile', icon: Settings },
];
const CHEMIST_NAV: NavItem[] = [
  { href: '/chemist', label: 'Prescriptions', icon: ReceiptText },
  { href: '/chemist/stock', label: 'Stock', icon: Pill },
  { href: '/chemist/sales', label: 'Bills', icon: IndianRupee },
  { href: '/chemist/shop', label: 'Shop details', icon: Store },
];
const LAB_NAV: NavItem[] = [
  { href: '/lab', label: 'Work board', icon: FlaskConical },
  { href: '/lab/patients', label: 'Patients', icon: UserRound },
  { href: '/lab/prices', label: 'Price list', icon: Tags },
  { href: '/lab/billing', label: 'Billing', icon: IndianRupee },
  { href: '/lab/profile', label: 'Details', icon: Building2 },
];
const PLACE = { DOCTOR: 'Doctor', RECEPTIONIST: 'Reception', CHEMIST: 'Chemist', LAB: 'Laboratory' } as const;

/** Shows the work screen to the right role and a sign-in form to everyone else. The APIs check the role again. */
export default function StaffShell({ role, children }: { role: keyof typeof PLACE; children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const place = PLACE[role];

  if (loading) return <Loader text="Getting your work screen ready…" className="min-h-dvh justify-center" />;

  if (user?.role !== role) {
    return (
      <div className="flex min-h-dvh flex-col">
        <div className="mx-auto my-auto w-full max-w-sm px-6 pt-12">
          <Logo suffix={place} />
          <h1 className="mb-6 mt-10 text-[34px] font-medium leading-10">Sign in</h1>
          {user ? (
            <p className="mb-4 rounded-control bg-warn-wash px-3 py-2 text-sm text-warn">
              {user.name} is signed in, but that is not a {place.toLowerCase()} account. Signing in here will switch accounts.
            </p>
          ) : null}
          <PhoneAuth role={role} />
        </div>
        <OtherSignIns except={role} />
      </div>
    );
  }

  const signOut = (
    <button type="button" onClick={logout} className="btn btn-quiet h-9 justify-start gap-2.5">
      <LogOut size={18} strokeWidth={1.5} className="text-muted" /> Sign out
    </button>
  );

  if (role === 'RECEPTIONIST') {
    return (
      <div className="min-h-dvh">
        <header className="border-b border-line bg-card">
          <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-6">
            <Logo suffix="Reception" />
            <nav className="ml-3 mr-auto sm:ml-6 flex gap-1" aria-label="Reception">
              {[
                { href: '/reception', label: 'Visits' },
                { href: '/reception/leads', label: 'Leads' },
              ].map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname === href ? 'page' : undefined}
                  className={`flex h-9 items-center gap-2 rounded-control px-3 text-sm transition-colors duration-150 ${
                    pathname === href ? 'bg-raised font-medium text-ink' : 'text-soft hover:bg-raised hover:text-ink'
                  }`}
                >
                  {label}
                  {label === 'Leads' ? <LeadCount /> : null}
                </Link>
              ))}
            </nav>
            <span className="max-sm:hidden">{signOut}</span>
            <button type="button" onClick={logout} className="btn btn-quiet size-9 px-0 sm:hidden" aria-label="Sign out">
              <LogOut size={18} strokeWidth={1.5} className="text-muted" />
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-6 py-6">{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="border-line bg-card max-lg:border-b lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:p-4">
        <div className="flex h-14 items-center justify-between px-4 lg:h-10 lg:px-2">
          <Logo suffix={place} />
          <div className="lg:hidden">{signOut}</div>
        </div>
        <nav className="flex gap-0.5 overflow-x-auto px-2 pb-2 lg:mt-6 lg:flex-col lg:p-0" aria-label={place}>
          {(role === 'CHEMIST' ? CHEMIST_NAV : role === 'LAB' ? LAB_NAV : DOCTOR_NAV).map(({ href, label, icon: Icon }) => {
            const on = (href === '/chemist' || href === '/lab' ? pathname === href : pathname.startsWith(href)) || (href === '/doctor/dashboard' && pathname.startsWith('/doctor/visits'));
            return (
              <Link
                key={href}
                href={href}
                aria-current={on ? 'page' : undefined}
                className={`flex h-9 shrink-0 items-center gap-2.5 rounded-control px-2 text-sm transition-colors duration-150 ${
                  on ? 'bg-raised font-medium text-ink' : 'text-soft hover:bg-raised hover:text-ink'
                }`}
              >
                <Icon size={18} strokeWidth={1.5} className={on ? 'text-accent' : 'text-muted'} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col max-lg:hidden">
          <p className="truncate px-2 pb-1 text-sm text-soft">{user.name}</p>
          {signOut}
        </div>
      </aside>
      <main className="mx-auto w-full max-w-[1280px] min-w-0 px-6 py-8">{children}</main>
    </div>
  );
}
