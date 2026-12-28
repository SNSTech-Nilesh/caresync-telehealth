import { doctorNames } from '@/lib/hours';
import type { DoctorProfileView } from '@/lib/types/booking';
import { Stethoscope } from '@/components/site/clinic-front';

export default function AboutDoctor({ doctor }: { doctor: DoctorProfileView }) {
  const { name, qualifications } = doctorNames(doctor);
  const facts = [
    ['Speciality', doctor.specialization],
    ['Qualifications', qualifications],
    ['Registration no.', doctor.registrationNumber],
    ['Sees patients', [doctor.isOfflineEnabled && 'At the clinic', doctor.isOnlineEnabled && 'On video'].filter(Boolean).join(' and ').replace('and On', 'and on')],
  ].filter((f): f is [string, string] => Boolean(f[1]));

  return (
    <section id="doctor" className="bg-raised">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-28">
        {/* The doctor's desk from above: their own letterhead, and a stethoscope */}
        <div className="relative h-[400px] overflow-hidden rounded-[20px] bg-marigold sm:h-[480px]" aria-hidden="true">
          <div className="absolute left-[8%] top-[11%] h-[110%] w-[62%] -rotate-[5deg] bg-white px-6 pt-7 shadow-[0_14px_30px_-10px_rgb(90_50_0/0.45)]">
            <p className="text-lg font-semibold leading-6 text-accent">{name}</p>
            <p className="mt-0.5 text-[13px] leading-[18px] text-soft">
              {qualifications ? `${qualifications}, ` : ''}
              {doctor.specialization}
            </p>
            <div className="mt-4 h-0.5 bg-accent" />
            <p className="mt-5 text-[28px] font-semibold leading-none text-accent">Rx</p>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="mt-8 h-px bg-ink/20" />
            ))}
          </div>
          <Stethoscope className="absolute -right-3 bottom-[3%] h-[66%] rotate-[8deg] sm:bottom-auto sm:top-[6%] sm:h-[92%] drop-shadow-[0_10px_10px_rgb(90_50_0/0.35)]" />
        </div>

        <div>
          <h2 className="text-[36px] font-medium leading-[44px] tracking-[-0.01em] sm:text-[44px] sm:leading-[52px]">About {name}</h2>
          {doctor.bio ? <p className="mt-5 text-xl leading-8 text-soft">{doctor.bio}</p> : null}
          <dl className="mt-8 divide-y divide-ink/15 border-y border-ink/15">
            {facts.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[136px_1fr] gap-4 py-3.5">
                <dt className="text-soft">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
