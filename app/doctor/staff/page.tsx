import Staff from '@/components/doctor/staff';
import Labs from '@/components/doctor/labs';

export default function Page() {
  return (
    <>
      <Staff />
      <div className="mt-10 max-w-3xl">
        <Labs />
      </div>
    </>
  );
}

// Staff screens render after sign-in is checked in the browser, so there is no instant shell to validate.
export const instant = false;
