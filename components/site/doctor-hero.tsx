import { doctorNames, rupees, weeklyHours } from '@/lib/hours';
import type { DoctorProfileView } from '@/lib/types/booking';
import NextOpening from '@/components/site/next-opening';
import { Bench, Garland, SnakePlant } from '@/components/site/clinic-front';

/** The front of the clinic: painted wall, signboard with the real details, bench outside. */
export default function DoctorHero({ doctor }: { doctor: DoctorProfileView }) {
  const { name, qualifications } = doctorNames(doctor);
  const where =
    doctor.isOnlineEnabled && doctor.isOfflineEnabled ? 'at the clinic or on video' : doctor.isOnlineEnabled ? 'on video' : 'at the clinic';

  return (
    <section className="relative overflow-hidden bg-wall">
      {/* Lower wall and red oxide floor */}
      <div className="absolute inset-x-0 bottom-0 h-[210px] border-t-[6px] border-accent/70 bg-dado" aria-hidden="true" />
      <div className="absolute inset-x-0 bottom-0 h-14 border-t-4 border-[#83402d] bg-floor" aria-hidden="true" />

      <div className="relative mx-auto grid max-w-6xl gap-x-16 px-6 pt-14 lg:min-h-[min(860px,calc(100dvh-64px))] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:pt-20">
        <div className="rise lg:pb-[260px]">
          <h1 className="text-balance text-[44px] font-medium leading-[1.04] tracking-[-0.025em] sm:text-[60px]">
            See {name} {where}
          </h1>
          <p className="mt-5 max-w-[30rem] text-lg leading-7 text-ink/80">
            Choose a time, get a token when you arrive, and keep every prescription on your phone.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#book" className="btn btn-primary btn-lg">
              Book a visit
            </a>
            <a href="#fees" className="btn btn-secondary btn-lg">
              See fees
            </a>
          </div>
        </div>

        <div className="rise relative mt-14 self-start pb-[132px] [animation-delay:60ms] lg:mt-2 lg:pb-[104px]">
          <div className="signboard relative rounded-[18px] p-3 text-white">
            <Garland className="absolute -left-[1%] -top-4 z-10 w-[102%] max-w-none" />
            <div className="relative rounded-[10px] border-2 border-white/85 px-5 pb-8 pt-16 sm:px-9 sm:pt-[72px]">
              <i className="screw bottom-3 left-3" />
              <i className="screw bottom-3 right-3" />
              <p className="text-[34px] font-semibold leading-[1.1] sm:text-[44px]">{name}</p>
              <p className="mt-2 text-lg leading-7">
                {qualifications ? <span className="font-medium">{qualifications}, </span> : null}
                {doctor.specialization}
              </p>
              <dl className="mt-6 divide-y divide-white/25 border-y border-white/25 text-[15px]">
                {weeklyHours(doctor.schedules).map((h) => (
                  <div key={h.days} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-white/85">{h.days}</dt>
                    <dd className="whitespace-nowrap font-medium tabular-nums">{h.hours}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-white/85">Consultation</dt>
                  <dd className="font-medium tabular-nums">{rupees(doctor.consultationFee)}</dd>
                </div>
              </dl>
              <NextOpening type={doctor.isOfflineEnabled ? 'OFFLINE' : 'ONLINE'} />
            </div>
          </div>
        </div>

        {/* Outside the door */}
        <div className="pointer-events-none absolute inset-x-6 bottom-5 flex items-end lg:w-[46%]">
          <SnakePlant className="h-[104px] shrink-0 lg:h-[230px]" />
          <Bench className="-ml-1 h-[72px] min-w-0 lg:h-[148px]" />
        </div>
      </div>
    </section>
  );
}
