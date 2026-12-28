import Token from '@/components/token';

/** What happens on the day, shown with the things the patient actually gets. The values are samples. */
export default function VisitSteps() {
  return (
    <section id="visit" className="bg-accent text-white">
      <div className="mx-auto max-w-6xl px-6 py-20 lg:py-28">
        <h2 className="max-w-xl text-[36px] font-medium leading-[44px] tracking-[-0.01em] sm:text-[44px] sm:leading-[52px]">
          What happens on the day
        </h2>
        <ol className="mt-14 grid gap-14 lg:grid-cols-[1fr_1fr_1.25fr] lg:gap-10">
          <li className="flex flex-col">
            <div className="flex pb-6 items-center lg:h-44 lg:pb-0" aria-hidden="true">
              <div className="rounded-[14px] bg-white px-7 py-5 text-ink">
                <p className="text-sm text-soft">Booking code</p>
                <p className="mt-1 text-[30px] font-semibold leading-9 tracking-[0.08em]">K7M2QXB</p>
              </div>
            </div>
            <Step title="Show your code">You get a booking code as soon as your visit is booked. Reception finds you with it, or with your mobile number.</Step>
          </li>
          <li className="flex flex-col">
            <div className="flex pb-6 items-center lg:h-44 lg:pb-0 gap-5" aria-hidden="true">
              <span className="[&_.token]:bg-marigold [&_.token]:text-ink">
                <Token n={12} size="lg" />
              </span>
              <span className="text-lg font-medium">2 ahead of you</span>
            </div>
            <Step title="Follow your token">Your token and the number of people ahead update on your phone, so you can wait where you like.</Step>
          </li>
          <li className="flex flex-col">
            <div className="flex items-end lg:h-44" aria-hidden="true">
              <div className="w-full max-w-sm rounded-t-[4px] lg:max-h-44 lg:overflow-hidden bg-white px-6 pt-5 text-ink">
                <p className="text-xl font-semibold text-accent">Rx</p>
                <div className="mt-2 grid grid-cols-[1fr_repeat(3,52px)] border-y border-ink/20 py-1.5 text-center text-xs text-soft">
                  <span className="text-left">Medicine</span>
                  <span>Morning</span>
                  <span>Noon</span>
                  <span>Night</span>
                </div>
                {[
                  ['Medicine name', '1', '–', '1'],
                  ['Medicine name', '–', '–', '1'],
                ].map((r, i) => (
                  <div key={i} className="grid grid-cols-[1fr_repeat(3,52px)] border-b border-ink/10 py-2.5 text-center text-sm font-medium tabular-nums">
                    <span className="text-left font-normal">{r[0]}</span>
                    <span>{r[1]}</span>
                    <span>{r[2]}</span>
                    <span>{r[3]}</span>
                  </div>
                ))}
              </div>
            </div>
            <Step title="Leave with a clear prescription">
              It is typed, with morning, noon and night marked for each medicine. Reception prints it, and a copy stays under My visits.
            </Step>
          </li>
        </ol>
      </div>
    </section>
  );
}

function Step({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-white/30 pt-5">
      <h3 className="text-xl font-medium leading-7">{title}</h3>
      <p className="mt-2 text-white/85">{children}</p>
    </div>
  );
}
