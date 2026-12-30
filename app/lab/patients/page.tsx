import LabPatients from '@/components/lab/patients';

export default function Page() {
  return <LabPatients />;
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
