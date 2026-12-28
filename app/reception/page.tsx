import type { Metadata } from 'next';
import { Suspense } from 'react';
import StaffShell from '@/components/staff/shell';
import Desk from '@/components/reception/desk';

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;

export const metadata: Metadata = { title: 'Reception' };

export default function Page() {
  return (
    <Suspense>
      <StaffShell role="RECEPTIONIST">
        <Desk />
      </StaffShell>
    </Suspense>
  );
}
