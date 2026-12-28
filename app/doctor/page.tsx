import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/doctor/dashboard');
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
