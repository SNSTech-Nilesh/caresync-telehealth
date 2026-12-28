'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/clinic-time';
import { rupees } from '@/lib/hours';
import { usePoll } from '@/lib/hooks/use-poll';
import { payWithRazorpay, type CheckoutResult } from '@/lib/payments/checkout';
import { REFUND_HOURS } from '@/lib/payments/rules';
import type { BookingState, ConfirmedBooking, DoctorProfileView, PendingBooking } from '@/lib/types/booking';

/** A time kept free while the person pays. */
export default function PayPanel({
  pending,
  doctor,
  user,
  openNow,
  onBooked,
  onEnded,
}: {
  pending: PendingBooking;
  doctor: DoctorProfileView;
  user: { name: string; phoneNumber: string };
  /** Open the payment window straight away, right after the form was sent. */
  openNow: boolean;
  onBooked: (a: ConfirmedBooking) => void;
  /** The time is no longer held. `message` says why, unless the person let it go. */
  onEnded: (message?: string) => void;
}) {
  const [left, setLeft] = useState(() => +new Date(pending.heldUntil) - Date.now());
  const [paying, setPaying] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opened = useRef(false);
  const done = useRef(false);

  const check = useCallback(
    async (result?: CheckoutResult) => {
      if (done.current) return;
      try {
        const r = await api<BookingState>(`/api/bookings/${pending.id}`, { body: result ?? {} });
        if (done.current || r.state === 'WAITING') return;
        // A payment the person has just made may take a moment to reach us, even if the hold has run out.
        if (r.state === 'EXPIRED' && (result || paid)) return;
        done.current = true;
        if (r.state === 'BOOKED') onBooked(r.appointment);
        else if (r.state === 'REFUNDED') onEnded('Your payment came after the time was given to someone else. The full amount is being sent back to you.');
        else onEnded('That time was let go because the fee was not paid. Pick a time to try again.');
      } catch (err) {
        if (result) setError(errorText(err));
      }
    },
    [pending.id, paid, onBooked, onEnded]
  );
  usePoll(check, paid ? 4_000 : 10_000);

  const pay = useCallback(async () => {
    if (pending.url) return void window.open(pending.url, '_blank', 'noopener');
    setPaying(true);
    setError(null);
    try {
      const about = `${pending.appointmentType === 'ONLINE' ? 'Video call' : 'Clinic visit'}, ${formatDate(pending.scheduledAt)} at ${formatTime(pending.scheduledAt)}`;
      const result = await payWithRazorpay(
        pending,
        { name: user.name, phone: user.phoneNumber },
        doctor.clinicName || doctor.fullName,
        about
      );
      if (result) {
        setPaid(true);
        await check(result);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPaying(false);
    }
  }, [pending, doctor, user, check]);

  useEffect(() => {
    if (!openNow || opened.current) return;
    opened.current = true;
    void pay();
  }, [openNow, pay]);

  useEffect(() => {
    const id = setInterval(() => setLeft(+new Date(pending.heldUntil) - Date.now()), 1000);
    return () => clearInterval(id);
  }, [pending.heldUntil]);
  const over = left <= 0;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- asks the server once the hold runs out
    if (over && !paying) void check();
  }, [over, paying, check]);

  const payLater = async () => {
    setPaying(true);
    setError(null);
    try {
      const r = await api<BookingState>(`/api/bookings/${pending.id}`, { body: { payAtClinic: true } });
      if (r.state === 'BOOKED') {
        done.current = true;
        return onBooked(r.appointment);
      }
      await check();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPaying(false);
    }
  };

  const letGo = async () => {
    setPaying(true);
    done.current = true;
    try {
      await api(`/api/bookings/${pending.id}`, { method: 'DELETE' });
    } catch {
      // The hold runs out on its own.
    }
    onEnded();
  };

  const secs = Math.max(0, Math.floor(left / 1000));
  return (
    <div className="mt-8 max-w-xl rounded-[20px] border border-ink/15 bg-wall p-6 sm:p-8" role="status">
      <p className="text-2xl font-medium leading-8">
        {formatDate(pending.scheduledAt, { weekday: 'long', day: 'numeric', month: 'long' })} at {formatTime(pending.scheduledAt)}
      </p>
      <p className="mt-2 text-soft">
        {pending.patientName}, {pending.appointmentType === 'ONLINE' ? 'video call' : 'at the clinic'}
      </p>
      {paid ? (
        <>
          <p className="mt-6 text-lg">Confirming your payment</p>
          <p className="mt-2 text-soft">
            This usually takes a few seconds. If it takes longer, do not pay again. Your visit will appear under My visits, or the money comes back to you.
          </p>
        </>
      ) : (
        <>
          <p className="mt-6">
            This time is kept for you until {formatTime(pending.heldUntil)}. {pending.appointmentType === 'OFFLINE' ? 'Pay now, or pay at the clinic when you come.' : 'Your visit is booked once the fee is paid.'}
          </p>
          {error ? (
            <p role="alert" className="mt-4 rounded-control bg-bad-wash px-3 py-2 text-sm text-bad">
              {error}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary btn-lg" disabled={paying || over} onClick={pay}>
              Pay {rupees(pending.rupees)}
              <span aria-hidden="true" className="tabular-nums opacity-80">
                {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
              </span>
            </button>
            {pending.appointmentType === 'OFFLINE' ? (
              <button type="button" className="btn btn-secondary btn-lg" disabled={paying || over} onClick={payLater}>
                Pay at clinic
              </button>
            ) : null}
            <button type="button" className="btn btn-quiet btn-lg" disabled={paying} onClick={letGo}>
              Choose another time
            </button>
          </div>
          <p className="mt-4 text-sm text-soft">If you pay now, you get a full refund when you cancel at least {REFUND_HOURS} hours before the visit.</p>
        </>
      )}
    </div>
  );
}
