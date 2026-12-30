import LabProfile from '@/components/lab/profile';

export default function Page() {
  return <LabProfile />;
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
