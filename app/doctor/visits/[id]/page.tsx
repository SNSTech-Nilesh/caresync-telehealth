import { Suspense } from 'react';
import VisitScreen from '@/components/doctor/visit-screen';

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;

type Props = { params: Promise<{ id: string }> };

export default function Page({ params }: Props) {
  return (
    <Suspense>
      <Inner params={params} />
    </Suspense>
  );
}

async function Inner({ params }: Props) {
  const { id } = await params;
  return <VisitScreen key={id} id={id} />;
}
