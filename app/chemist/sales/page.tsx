import Sales from '@/components/chemist/sales';

export default function Page() {
  return <Sales />;
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
