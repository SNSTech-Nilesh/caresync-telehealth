'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import SlotPicker from '@/components/slot-picker';
import Segmented from '@/components/segmented';
import BirthDate from '@/components/birth-date';
import PayPanel from '@/components/site/pay-panel';
import MyVisits from '@/components/site/my-visits';
import { openAuthDialog, useAuth } from '@/lib/hooks/use-auth';
import { api, errorText } from '@/lib/api';
import { rupees } from '@/lib/hours';
import { formatDate, formatTime } from '@/lib/clinic-time';
import { generateGoogleCalendarUrl } from '@/lib/services/calendar-url';
import { REFUND_HOURS } from '@/lib/payments/rules';
import type { BookingState, ConfirmedBooking, DoctorProfileView, PendingBooking, TimeSlot, VisitType } from '@/lib/types/booking';

export default function BookingAndVisits({ doctor }: { doctor: DoctorProfileView }) {
  const { user } = useAuth();
  const patient = user?.role === 'PATIENT' ? user : null;
  const [type, setType] = useState<VisitType>(doctor.isOfflineEnabled ? 'OFFLINE' : 'ONLINE');
  const [slot, setSlot] = useState<TimeSlot | null>(null);
  const [who, setWho] = useState<'SELF' | 'FAMILY'>('SELF');
  const [family, setFamily] = useState({ name: '', relation: 'Child' });
  const [about, setAbout] = useState({ gender: '', dateOfBirth: '', reason: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<ConfirmedBooking | null>(null);
  const [held, setHeld] = useState<{ pending: PendingBooking; openNow: boolean } | null>(null);
  const [version, setVersion] = useState(0);
  const waitingForSignIn = useRef(false);
  const free = doctor.consultationFee < 1;
  const closed = !doctor.isOnlineEnabled && !doctor.isOfflineEnabled;

  const book = useCallback(async () => {
    if (!slot) return;
    setBusy(true);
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
          chiefComplaint: about.reason,
        },
      });
      if (result.state === 'BOOKED') setBooked(result.appointment);
      else if (result.state === 'WAITING') setHeld({ pending: result.pending, openNow: true });
      setSlot(null);
    } catch (err) {
      setError(errorText(err));
      setSlot(null);
    } finally {
      setVersion((v) => v + 1);
      setBusy(false);
    }
  }, [slot, doctor.id, type, who, family, about]);

  // Finishes the booking the person had already filled in before signing in.
  useEffect(() => {
    if (patient && waitingForSignIn.current) {
      waitingForSignIn.current = false;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- continues the submitted form once sign-in completes
      void book();
    }
  }, [patient, book]);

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

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot) return setError('Choose a time first.');
    if (user && !patient) return setError('You are signed in with a staff account. Book from your work screen instead.');
    if (!patient) {
      waitingForSignIn.current = true;
      openAuthDialog({ notice: 'Confirm your mobile number, then pay the fee to book the time you chose.' });
      return;
    }
    void book();
  };

  return (
    <>
      <section id="book" className="bg-card">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:py-24">
          <h2 className="text-[36px] font-medium leading-[44px] tracking-[-0.01em] sm:text-[44px] sm:leading-[52px]">
            {booked ? 'Your visit is booked' : held && patient ? 'Pay to finish booking' : 'Pick a time'}
          </h2>

          {closed ? (
            <p className="mt-4 text-lg text-soft">Bookings are paused right now. Please check again later.</p>
          ) : booked ? (
            <Confirmed booking={booked} doctor={doctor} onAgain={() => setBooked(null)} />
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
                    }}
                    options={[
                      { value: 'OFFLINE', label: 'At the clinic', disabled: !doctor.isOfflineEnabled },
                      { value: 'ONLINE', label: 'Video call', disabled: !doctor.isOnlineEnabled },
                    ]}
                  />
                </div>
                <SlotPicker type={type} value={slot} onChange={setSlot} version={version} />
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
                <BirthDate value={about.dateOfBirth} onChange={(dateOfBirth) => setAbout((a) => ({ ...a, dateOfBirth }))} />
                <div>
                  <p className="label">Sex</p>
                  <Segmented
                    large
                    label="Sex"
                    value={about.gender}
                    onChange={(gender) => setAbout({ ...about, gender: gender === about.gender ? '' : gender })}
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
                    value={about.reason}
                    onChange={(e) => setAbout({ ...about, reason: e.target.value })}
                  />
                </div>
                {error ? (
                  <p role="alert" className="rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
                    {error}
                  </p>
                ) : null}
                <button className="btn btn-primary btn-lg w-full" disabled={busy || !slot}>
                  {busy
                    ? 'Keeping your time…'
                    : slot
                      ? `${free ? 'Book' : 'Pay and book'} ${formatDate(slot.isoString, { weekday: 'short', day: 'numeric', month: 'short' })}, ${slot.time}`
                      : 'Choose a time'}
                </button>
                <p className="text-sm text-soft">
                  {free
                    ? 'There is no fee for this visit'
                    : `${rupees(doctor.consultationFee)} consultation fee, paid now by UPI, card or net banking. Full refund if you cancel at least ${REFUND_HOURS} hours before.`}
                </p>
              </div>
            </form>
          )}
        </div>
      </section>
      {patient ? <MyVisits doctor={doctor} version={version} onChanged={() => setVersion((v) => v + 1)} /> : null}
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
