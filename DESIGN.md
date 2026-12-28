# CareSync design notes

Tokens live in `app/globals.css` (`@theme`). Use them instead of raw values.

- **Character:** steady, clear, neighbourly. The visual world is an Indian clinic: painted signboard, prescription pad, token slips.
- **Colour:** neutral greys with one accent, enamel green `#0f4a38`. Amber and red only carry meaning (missed visit, error).
- **Type:** Instrument Sans, weights 400, 500 and 600. Sentence case. `tabular-nums` for anything counted or timed.
- **Signature:** the notched token slip (`components/token.tsx`). It only ever holds a token number, plus the logo mark.
- **Hero:** the clinic signboard (`components/site/doctor-hero.tsx`), filled from the doctor's saved profile and hours.
- **Controls:** `.btn`, `.field`, `.panel`, `.label`. Radius 8 for controls, 14 for panels, spacing on a 4px grid.
- **Icons:** lucide, 16 or 18px, stroke 1.5, only where they help scanning.
- **Not used:** gradients on surfaces (except the signboard's enamel), glass, glow, emoji, uppercase tracked labels, invented numbers.

## Patient site

The patient site is the front of the clinic: a limewashed wall (`wall`), a painted lower wall (`dado`), a red oxide floor (`floor`) and marigolds (`marigold`). These colours are for the patient site only; staff screens stay neutral. The drawings live in `components/site/clinic-front.tsx`.

Order: signboard hero, booking, about the doctor, fees, what happens on the day, questions, clinic and map. Doctor details, fees and hours always come from the doctor's profile. Do not add ratings, patient counts or testimonials unless the clinic supplies real ones.

Patient forms use `.btn-lg` and `.field-lg` (48px). Staff screens use the 40px sizes.

## Chemist counter

`/chemist` uses the same shell and 40px controls as the doctor portal. The chemist sees medicines, the prescriber and the patient's name, age, sex and mobile. Never add complaints, diagnosis, notes, vitals or tests to these screens or their queries (`lib/chemist/server.ts` lists what may be read).

A stocked medicine is only matched on its own when the full name and strength agree. Anything else is the chemist's choice and shows a warning.

## Online payment and leads

- A visit booked on the website, WhatsApp or by phone assistant exists only after Razorpay confirms the fee to our server. Before that it is a `BookingRequest` that keeps the time free for 10 minutes (up to an hour for a payment link).
- An unpaid request is a lead. Reception works through them at `/reception/leads`.
- Refund rule, in `lib/payments/rules.ts`: full refund when the patient cancels at least 4 hours before or the clinic cancels, otherwise none. The site copy reads the same number.
- Always say what happens to the money: before paying, before cancelling, and after.
