import type { Metadata } from 'next';
import PatientAuthPage from '@/components/patient-auth-page';

export const metadata: Metadata = { title: 'Create your account' };

export default function Page() {
  return <PatientAuthPage title="Create your account" mode="SIGNUP" />;
}
