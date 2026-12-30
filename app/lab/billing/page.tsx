import LabBilling from '@/components/lab/billing';

export default function Page() {
  return <LabBilling />;
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
