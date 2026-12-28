import Stock from '@/components/chemist/stock';

export default function Page() {
  return <Stock />;
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
