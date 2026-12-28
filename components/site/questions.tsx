import { REFUND_HOURS } from '@/lib/payments/rules';
import { Plus } from 'lucide-react';

const QUESTIONS: [string, string][] = [
  ['When do I pay?', 'When you book online. Your time is kept for 10 minutes while you pay, and the visit is booked once the payment goes through. If it does not, reception may call to help you finish.'],
  ['Can I book for my child or a parent?', 'Yes. Choose “For a family member” and add their name. Each person keeps a separate history, even on the same mobile number.'],
  ['How do I cancel, and do I get my money back?', `Sign in, open My visits and press Cancel. If you paid online, you get the full fee back when you cancel at least ${REFUND_HOURS} hours before, or whenever the clinic cancels. Later cancellations and missed visits are not refunded.`],
  ['How does a video call work?', 'You get a Google Meet link when your visit is booked. It is saved under My visits, so open it there at your visit time.'],
  ['Can I come without booking?', 'Yes. Reception can add you when you arrive and give you the next token. Booking first means a time is held for you.'],
  ['Where do I find an old prescription?', 'Sign in with the same mobile number and open My visits. You can view, print or download each prescription there.'],
];

export default function Questions() {
  return (
    <section id="questions" className="bg-card">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 lg:grid-cols-[1fr_1.6fr] lg:gap-16 lg:py-28">
        <h2 className="text-[36px] font-medium leading-[44px] tracking-[-0.01em] sm:text-[44px] sm:leading-[52px]">Before you book</h2>
        <div className="divide-y divide-ink/15 border-y border-ink/15">
          {QUESTIONS.map(([q, a]) => (
            <details key={q} className="group" name="questions">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-4 text-lg font-medium leading-7 hover:text-accent [&::-webkit-details-marker]:hidden">
                {q}
                <Plus size={18} strokeWidth={1.5} className="shrink-0 text-soft transition-transform duration-150 group-open:rotate-45" />
              </summary>
              <p className="max-w-xl pb-6 text-base leading-6 text-soft">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
