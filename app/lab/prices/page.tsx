import LabPrices from '@/components/lab/prices';

export default function Page() {
  return <LabPrices />;
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
