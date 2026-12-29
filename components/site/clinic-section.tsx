import { mapsUrl, weeklyHours } from '@/lib/hours';
import type { DoctorProfileView } from '@/lib/types/booking';
import type { DoctorPicture } from '@/lib/types/doctor-page';
import ClinicPhotos from '@/components/site/clinic-photos';

export default function ClinicSection({ doctor, photos }: { doctor: DoctorProfileView; photos: DoctorPicture[] }) {
  return (
    <section id="clinic" className="bg-wall">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 lg:grid-cols-[1fr_1.3fr] lg:gap-16 lg:py-28">
        <div>
          <h2 className="text-[42px] font-medium leading-[50px] tracking-[-0.01em] sm:text-[52px] sm:leading-[60px]">
            {doctor.clinicName || 'Find the clinic'}
          </h2>
          <p className="mt-5 max-w-md text-lg leading-7 text-ink/80">{doctor.clinicAddress}</p>
          <dl className="mt-6 border-t border-ink/15">
            {weeklyHours(doctor.schedules).map((h) => (
              <div key={h.days} className="flex justify-between gap-4 border-b border-ink/15 py-3">
                <dt className="text-ink/80">{h.days}</dt>
                <dd className="whitespace-nowrap font-medium tabular-nums">{h.hours}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <a className="btn btn-primary btn-lg" href={mapsUrl(doctor.clinicAddress)} target="_blank" rel="noopener noreferrer">
              Get directions
            </a>
            {doctor.clinicPhone ? (
              <a className="btn btn-secondary btn-lg tabular-nums" href={`tel:${doctor.clinicPhone.replace(/\s/g, '')}`}>
                Call {doctor.clinicPhone}
              </a>
            ) : null}
          </div>
        </div>
        <iframe
          title={`Map: ${doctor.clinicAddress}`}
          src={`https://www.google.com/maps?q=${encodeURIComponent(doctor.clinicAddress)}&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-80 w-full rounded-[20px] border border-ink/15 bg-raised lg:h-full lg:min-h-[420px]"
        />
      </div>
      {photos.length ? (
        <div className="mx-auto max-w-6xl px-6 pb-20 lg:pb-28">
          <ClinicPhotos photos={photos.slice(0, 5)} />
        </div>
      ) : null}
    </section>
  );
}
