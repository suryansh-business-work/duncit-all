import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { fill, type BookingCopy } from './copy';
import type { Booking } from './operations';
import { describeSlot } from './slots';
import { GHOST_BUTTON, PRIMARY_BUTTON } from './ui';

interface Props {
  booking: Booking;
  slot: string;
  email: string;
  copy: BookingCopy;
  /** The Duncit web app, where an account that exists now can sign in. */
  appUrl: string;
  homeUrl: string;
}

/** The booking, confirmed: when, the request number to quote, and what to do next. */
export function DoneStep({ booking, slot, email, copy, appUrl, homeUrl }: Readonly<Props>) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  const when = describeSlot(booking.meeting.requested_at ?? slot);
  const withAccount = booking.booked_as !== 'GUEST';

  return (
    <motion.div className="text-center" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
      <motion.span
        className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-primary-fill text-3xl text-on-primary shadow-soft"
        initial={{ scale: 0, rotate: -90 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }}
        aria-hidden="true"
      >
        <i className="fa-solid fa-check" />
      </motion.span>
      <h3 ref={headingRef} tabIndex={-1} className="mt-6 font-head text-3xl font-extrabold tracking-tight text-ink focus:outline-none">
        {copy.doneHeading}
      </h3>
      <p className="mx-auto mt-3 max-w-md text-base text-ink-soft">{fill(copy.doneText, { when, email })}</p>
      {booking.meeting.request_no ? (
        <p className="mt-4 inline-block rounded-full bg-primary-light px-4 py-1.5 font-head text-sm font-extrabold text-ink">
          {fill(copy.doneRequest, { number: booking.meeting.request_no })}
        </p>
      ) : null}
      {withAccount ? <p className="mx-auto mt-4 max-w-md text-sm text-ink">{fill(copy.doneAccount, { email })}</p> : null}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {withAccount ? (
          <a className={PRIMARY_BUTTON} href={appUrl}>
            {copy.doneApp}
            <i className="fa-solid fa-arrow-right" aria-hidden="true" />
          </a>
        ) : null}
        <a className={GHOST_BUTTON} href={homeUrl}>
          {copy.doneHome}
        </a>
      </div>
    </motion.div>
  );
}
