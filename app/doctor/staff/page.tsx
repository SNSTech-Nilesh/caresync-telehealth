import Staff from '@/components/doctor/staff';

export default function Page() {
  return <Staff />;
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
