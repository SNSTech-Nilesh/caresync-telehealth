import { rupees } from '@/lib/hours';
import type { DoctorProfileView } from '@/lib/types/booking';

/** The rate board by the reception window. */
export default function Fees({ doctor }: { doctor: DoctorProfileView }) {
  const rows = [
    doctor.isOfflineEnabled && { name: 'Clinic visit', note: 'Token on arrival, printed prescription' },
    doctor.isOnlineEnabled && { name: 'Video call', note: 'Google Meet link, prescription on your phone' },
  ].filter((r): r is { name: string; note: string } => Boolean(r));

  return (
    <section id="fees" className="bg-card">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-20 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:py-28">
        <div>
          <h2 className="text-[42px] font-medium leading-[50px] tracking-[-0.01em] sm:text-[52px] sm:leading-[60px]">Fees</h2>
          <p className="mt-5 max-w-sm text-lg leading-7 text-soft">
            Pay at the clinic by cash, UPI or card, or pay online when you book. Video calls are paid online. Medicines and tests are not included.
          </p>
          <a href="#book" className="btn btn-primary btn-lg mt-8">
            Pick a time
          </a>
        </div>
        <div className="overflow-hidden rounded-[18px] border-[10px] border-accent bg-[#fdfdfa] shadow-[0_18px_36px_-14px_rgb(23_32_28/0.35)]">
          <div className="flex justify-between bg-accent px-5 pb-3 pt-1 font-medium text-white sm:px-8">
            <span>Consultation, {doctor.slotDurationMinutes} minutes</span>
            <span>Fee</span>
          </div>
          <dl className="divide-y divide-ink/15 px-5 sm:px-8">
            {rows.map((r) => (
              <div key={r.name} className="flex items-center justify-between gap-6 py-7">
                <dt>
                  <span className="block text-2xl font-medium leading-8">{r.name}</span>
                  <span className="text-soft">{r.note}</span>
                </dt>
                <dd className="text-[36px] font-semibold leading-none tracking-[-0.01em] tabular-nums text-accent sm:text-[48px]">
                  {rupees(doctor.consultationFee)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
