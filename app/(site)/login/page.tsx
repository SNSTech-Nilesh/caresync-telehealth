import type { Metadata } from 'next';
import PatientAuthPage from '@/components/patient-auth-page';

export const metadata: Metadata = { title: 'Sign in' };

export default function Page() {
  return <PatientAuthPage title="Sign in" mode="LOGIN" />;
}
