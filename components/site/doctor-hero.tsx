import { doctorNames } from '@/lib/hours';
import type { DoctorProfileView } from '@/lib/types/booking';
import ClinicStreet from '@/components/site/clinic-street/clinic-street';
import Greeting from '@/components/site/greeting';

/** The first thing a visitor sees: the clinic on its street at dusk, with the doctor's name lit over the door. */
export default function DoctorHero({ doctor }: { doctor: DoctorProfileView }) {
  const { name, qualifications } = doctorNames(doctor);
  const where =
    doctor.isOnlineEnabled && doctor.isOfflineEnabled ? 'Visit the clinic or talk on video' : doctor.isOnlineEnabled ? 'Talk to the doctor on video' : 'Visit the clinic';
  const detail = [...new Set([qualifications, doctor.specialization].map((t) => (t ?? '').replace(/[,\s]+$/, '')).filter(Boolean))].join(', ');

  return (
    <section className="dusk relative isolate min-h-[max(calc(100svh-4rem),42rem)] overflow-hidden text-white lg:min-h-[max(calc(100svh-4rem),38rem)]">
      <ClinicStreet name={name} detail={detail} />
      <div className="dusk-shade pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="pointer-events-none relative mx-auto max-w-6xl px-6 pt-6 lg:pt-[clamp(1.5rem,7svh,5rem)]">
        <div className="rise pointer-events-auto w-fit">
          <Greeting where={where} />
          <a href="#book" className="btn btn-lit mt-8 h-16 rounded-[14px] px-10 text-xl font-bold text-ink focus-visible:outline-white">
            Book a visit
          </a>
        </div>
      </div>
    </section>
  );
}
