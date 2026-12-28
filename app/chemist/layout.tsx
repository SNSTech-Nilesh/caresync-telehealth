import type { Metadata } from 'next';
import { Suspense } from 'react';
import StaffShell from '@/components/staff/shell';

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;

export const metadata: Metadata = { title: 'Chemist' };

export default function ChemistLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <StaffShell role="CHEMIST">{children}</StaffShell>
    </Suspense>
  );
}
