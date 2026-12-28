import DoctorProfile from '@/components/doctor/profile';

export default function Page() {
  return <DoctorProfile />;
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
