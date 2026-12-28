'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/hooks/use-auth';

const STAFF = [
  { href: '/doctor', label: 'Doctor sign in' },
  { href: '/reception', label: 'Reception sign in' },
  { href: '/chemist', label: 'Chemist sign in' },
];

/** Staff sign-in links in the footer, only for visitors who are signed out. */
export default function StaffLinks() {
  const { user, loading } = useAuth();
  if (loading || user) return null;
  return STAFF.map((s) => (
    <Link key={s.href} href={s.href} className="hover:text-white">
      {s.label}
    </Link>
  ));
}
