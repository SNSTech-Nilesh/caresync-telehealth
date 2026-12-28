import type { Metadata } from 'next';
import { Suspense } from 'react';
import StaffShell from '@/components/staff/shell';
import Leads from '@/components/reception/leads';

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;

export const metadata: Metadata = { title: 'Leads' };

export default function Page() {
  return (
    <Suspense>
      <StaffShell role="RECEPTIONIST">
        <Leads />
      </StaffShell>
    </Suspense>
  );
}
