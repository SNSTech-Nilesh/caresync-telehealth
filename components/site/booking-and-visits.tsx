'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import SlotPicker from '@/components/slot-picker';
import Segmented from '@/components/segmented';
import BirthDate from '@/components/birth-date';
import PayPanel from '@/components/site/pay-panel';
import MyVisits from '@/components/site/my-visits';
import { getStoredUser, openAuthDialog, useAuth, useSignOuts, type AuthUser } from '@/lib/hooks/use-auth';
import { api, errorText } from '@/lib/api';
import { rupees } from '@/lib/hours';
import { formatDate, formatTime } from '@/lib/clinic-time';
import { generateGoogleCalendarUrl } from '@/lib/services/calendar-url';
import { REFUND_HOURS } from '@/lib/payments/rules';
import type { BookingState, ConfirmedBooking, DoctorProfileView, PendingBooking, TimeSlot, Visit, VisitType } from '@/lib/types/booking';

/** Paid online while booking, or to reception on the day. */
type Payment = 'NOW' | 'CLINIC';

const NOBODY = { gender: '', dateOfBirth: '' };

/** What was filled in stays while someone signs in, and is cleared before anyone else can see it. */
export default function BookingAndVisits({ doctor }: { doctor: DoctorProfileView }) {
  const { user } = useAuth();
  const [last, setLast] = useState<{ id?: string; turn: number }>({ turn: 0 });
  if (user && user.id !== last.id) setLast({ id: user.id, turn: last.id ? last.turn + 1 : last.turn });
  const signOuts = useSignOuts();
  return <Booking key={`${signOuts}-${last.turn}`} doctor={doctor} user={user} />;
}

function Booking({ doctor, user }: { doctor: DoctorProfileView; user: AuthUser | null }) {
  const patient = user?.role === 'PATIENT' ? user : null;
  const [type, setType] = useState<VisitType>(doctor.isOfflineEnabled ? 'OFFLINE' : 'ONLINE');
  const [slot, setSlot] = useState<TimeSlot | null>(null);
  const [who, setWho] = useState<'SELF' | 'FAMILY'>('SELF');
  const [family, setFamily] = useState({ name: '', relation: 'Child' });
  const [people, setPeople] = useState({ SELF: NOBODY, FAMILY: NOBODY });
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<Payment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<ConfirmedBooking | null>(null);
  const [held, setHeld] = useState<{ pending: PendingBooking; openNow: boolean } | null>(null);
  const [version, setVersion] = useState(0);
  /** The button pressed before signing in. */
  const waitingForSignIn = useRef<Payment | null>(null);
  const about = people[who];
  const setAbout = (patch: Partial<typeof NOBODY>) => setPeople((p) => ({ ...p, [who]: { ...p[who], ...patch } }));
  const free = doctor.consultationFee < 1;
  const canPayLater = !free && type === 'OFFLINE';
  const closed = !doctor.isOnlineEnabled && !doctor.isOfflineEnabled;

  const book = useCallback(async (payment: Payment) => {
    if (!slot) return;
    setBusy(payment);
    setError(null);
    try {
      const result = await api<BookingState>('/api/bookings', {
        body: {
          doctorId: doctor.id,
          scheduledAt: slot.isoString,
          appointmentType: type,
          bookedForName: who === 'FAMILY' ? family.name : undefined,
          relation: who === 'FAMILY' ? family.relation : 'Self',
          gender: about.gender,
          dateOfBirth: about.dateOfBirth,
          chiefComplaint: reason,
          payAtClinic: payment === 'CLINIC',
        },
      });
      if (result.state === 'BOOKED') setBooked(result.appointment);
      else if (result.state === 'WAITING') setHeld({ pending: result.pending, openNow: true });
      setSlot(null);
    } catch (err) {
      if (!getStoredUser()) {
        // Signed out in the meantime: sign in again and carry on where they were.
        waitingForSignIn.current = payment;
        openAuthDialog({ notice: 'You were signed out. Confirm your mobile number again to finish booking.' });
        return;
      }
      setError(errorText(err)); // the refreshed list clears the time if someone else has it now
    } finally {
      setVersion((v) => v + 1);
      setBusy(null);
    }
  }, [slot, doctor.id, type, who, family, about, reason]);

  // Finishes the booking the person had already filled in before signing in.
  useEffect(() => {
    const payment = waitingForSignIn.current;
    if (patient && payment) {
      waitingForSignIn.current = null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- continues the submitted form once sign-in completes
      void book(payment);
    }
  }, [patient, book]);

  // Closing the sign-in window means they do not want to book right now.
  useEffect(() => {
    const cancel = () => {
      waitingForSignIn.current = null;
    };
    window.addEventListener('caresync_auth_cancelled', cancel);
    return () => window.removeEventListener('caresync_auth_cancelled', cancel);
  }, []);

  // A reload or a payment link from reception: show the time already being kept.
  const patientId = patient?.id;
  useEffect(() => {
    if (!patientId || waitingForSignIn.current) return;
    let active = true;
    api<{ pending: PendingBooking | null }>('/api/bookings')
      .then(({ pending }) => active && pending && setHeld((h) => h ?? { pending, openNow: false }))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [patientId]);

  const onBooked = useCallback((a: ConfirmedBooking) => {
    setHeld(null);
    setBooked(a);
    setVersion((v) => v + 1);
  }, []);
  const onEnded = useCallback((message?: string) => {
    setHeld(null);
    setError(message ?? null);
    setVersion((v) => v + 1);
  }, []);

  const bookAnother = () => {
    setBooked(null);
    setFamily({ name: '', relation: 'Child' });
    setPeople((p) => ({ ...p, FAMILY: NOBODY }));
    setWho('SELF');
    setReason('');
  };
  // A visit that has been cancelled, here or by the clinic, is no longer "booked".
  const onVisits = useCallback((visits: Visit[]) => {
    setBooked((b) => (b && visits.some((v) => v.id === b.id && v.status === 'CANCELLED') ? null : b));
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const pressed = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const payment: Payment = pressed?.value === 'CLINIC' ? 'CLINIC' : 'NOW';
    if (!slot) return setError('Choose a time first.');
    if (who === 'FAMILY' && !family.name.trim()) return setError('Enter the name of the person the visit is for.');
    if (user && !patient) return setError('You are signed in with a staff account. Book from your work screen instead.');
    if (!patient) {
      waitingForSignIn.current = payment;
      openAuthDialog({ notice: 'Confirm your mobile number to book the time you chose.' });
      return;
    }
    void book(payment);
  };

  return (
    <>
      <section id="book" className="bg-card">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:py-24">
          <h2 className="text-[36px] font-medium leading-[44px] tracking-[-0.01em] sm:text-[44px] sm:leading-[52px]">
            {booked && patient ? 'Your visit is booked' : held && patient ? 'Pay to finish booking' : 'Pick a time'}
          </h2>

          {closed ? (
            <p className="mt-4 text-lg text-soft">Bookings are paused right now. Please check again later.</p>
          ) : booked && patient ? (
            <Confirmed booking={booked} doctor={doctor} onAgain={bookAnother} />
          ) : held && patient ? (
            <PayPanel
              key={held.pending.id}
              pending={held.pending}
              openNow={held.openNow}
              doctor={doctor}
              user={patient}
              onBooked={onBooked}
              onEnded={onEnded}
            />
          ) : (
            <form onSubmit={submit} className="mt-8 grid overflow-hidden rounded-[20px] border border-ink/15 lg:grid-cols-[1.35fr_1fr]">
              <div className="p-5 sm:p-8">
                <div className="mb-6">
                  <Segmented
                    large
                    label="Visit type"
                    value={type}
                    onChange={(v) => {
                      setType(v);
                      setSlot(null);
                      setError(null);
                    }}
                    options={[
                      { value: 'OFFLINE', label: 'At the clinic', disabled: !doctor.isOfflineEnabled },
                      { value: 'ONLINE', label: 'Video call', disabled: !doctor.isOnlineEnabled },
                    ]}
                  />
                </div>
                <SlotPicker
                  type={type}
                  value={slot}
                  onChange={(s) => {
                    setSlot(s);
                    if (s) setError(null);
                  }}
                  version={version}
                />
              </div>

              <div className="space-y-5 bg-wall p-5 sm:p-8">
                <Segmented
                  large
                  label="Who is this visit for"
                  value={who}
                  onChange={setWho}
                  options={[
                    { value: 'SELF', label: 'For me' },
                    { value: 'FAMILY', label: 'For a family member' },
                  ]}
                />
                {who === 'FAMILY' ? (
                  <div className="grid grid-cols-[minmax(0,1fr)_132px] gap-3">
                    <div>
                      <label className="label" htmlFor="f-name">
                        Their full name
                      </label>
                      <input id="f-name" className="field field-lg" required value={family.name} onChange={(e) => setFamily({ ...family, name: e.target.value })} />
                    </div>
                    <div>
                      <label className="label" htmlFor="f-rel">
                        Relation
                      </label>
                      <select id="f-rel" className="field field-lg" value={family.relation} onChange={(e) => setFamily({ ...family, relation: e.target.value })}>
                        {['Child', 'Parent', 'Spouse', 'Sibling', 'Other'].map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : null}
                <BirthDate key={who} value={about.dateOfBirth} onChange={(dateOfBirth) => setAbout({ dateOfBirth })} />
                <div>
                  <p className="label">Sex</p>
                  <Segmented
                    large
                    label="Sex"
                    value={about.gender}
                    onChange={(gender) => setAbout({ gender: gender === about.gender ? '' : gender })}
                    options={['Female', 'Male', 'Other'].map((g) => ({ value: g, label: g }))}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="b-reason">
                    Reason for the visit
                  </label>
                  <textarea
                    id="b-reason"
                    className="field field-lg"
                    rows={3}
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
                {error ? (
                  <p role="alert" className="rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
                    {error}
                  </p>
                ) : null}
                <div>
                  <p className="mb-3 text-lg font-medium" aria-live="polite">
                    {slot ? `${formatDate(slot.isoString, { weekday: 'short', day: 'numeric', month: 'short' })}, ${slot.time}` : 'Choose a time'}
                  </p>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button className="btn btn-primary btn-lg flex-1" value="NOW" disabled={!!busy || !slot}>
                      {busy === 'NOW' ? 'Booking…' : 'Book now'}
                    </button>
                    {canPayLater ? (
                      <button className="btn btn-secondary btn-lg flex-1" value="CLINIC" disabled={!!busy || !slot}>
                        {busy === 'CLINIC' ? 'Booking…' : 'Pay at clinic'}
                      </button>
                    ) : null}
                  </div>
                </div>
                <p className="text-sm text-soft">
                  {free
                    ? 'There is no fee for this visit'
                    : canPayLater
                      ? `The fee is ${rupees(doctor.consultationFee)}. Book now to pay online, or book and pay at the clinic when you come.`
                      : `${rupees(doctor.consultationFee)} consultation fee, paid now by UPI, card or net banking. Full refund if you cancel at least ${REFUND_HOURS} hours before.`}
                </p>
              </div>
            </form>
          )}
        </div>
      </section>
      {patient ? <MyVisits doctor={doctor} version={version} onChanged={() => setVersion((v) => v + 1)} onVisits={onVisits} /> : null}
    </>
  );
}

function Confirmed({ booking, doctor, onAgain }: { booking: ConfirmedBooking; doctor: DoctorProfileView; onAgain: () => void }) {
  const online = booking.appointmentType === 'ONLINE';
  const start = new Date(booking.scheduledAt);
  const calendar = generateGoogleCalendarUrl({
    title: `Visit with ${doctor.fullName}`,
    description: online ? `Join: ${booking.meetLink ?? ''}` : `Booking code ${booking.bookingCode ?? ''}`,
    location: online ? (booking.meetLink ?? '') : doctor.clinicAddress,
    startTime: start,
    endTime: new Date(+start + doctor.slotDurationMinutes * 60_000),
  });
  return (
    <div className="rise mt-8 max-w-xl" role="status">
      <p className="text-2xl font-medium leading-8">
        {booking.bookedForName}, {formatDate(start, { weekday: 'long', day: 'numeric', month: 'long' })} at {formatTime(start)}
      </p>
      <p className="mt-3 text-soft">
        {online ? 'The video link is also saved under My visits.' : 'Show this code at reception when you arrive and you will get your token.'}
      </p>
      {!online && booking.bookingCode ? <p className="mt-6 text-[40px] font-semibold leading-none tracking-[0.08em] tabular-nums">{booking.bookingCode}</p> : null}
      {booking.feeDue ? <p className="mt-6 font-medium">Pay {rupees(doctor.consultationFee)} at reception when you arrive, by cash, UPI or card.</p> : null}
      <div className="mt-8 flex flex-wrap gap-3">
        {online && booking.meetLink ? (
          <a className="btn btn-primary h-11" href={booking.meetLink} target="_blank" rel="noopener noreferrer">
            Open video link
          </a>
        ) : null}
        <a className="btn btn-secondary h-11" href={calendar} target="_blank" rel="noopener noreferrer">
          Add to calendar
        </a>
        <button type="button" className="btn btn-quiet h-11" onClick={onAgain}>
          Book another
        </button>
      </div>
    </div>
  );
}
