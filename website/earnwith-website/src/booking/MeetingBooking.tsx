import { AnimatePresence, MotionConfig } from 'motion/react';
import type { CaptchaCopy } from '@duncit/captcha';
import { BookingBoundary } from './BookingBoundary';
import type { BookingCopy, Step, MeetingKind } from '@duncit/earn-meeting';
import { DoneStep } from './DoneStep';
import { Progress } from './Progress';
import { renderStep } from './stepView';
import { bookingView, useBookingFlow } from '@duncit/earn-meeting/react';

export interface MeetingBookingProps {
  kind: MeetingKind;
  graphqlUrl: string;
  mainSiteUrl: string;
  /** The Duncit web app, for "Open Duncit" once an account exists. */
  appUrl: string;
  homeUrl: string;
  copy: BookingCopy;
  captchaCopy: CaptchaCopy;
}

/** Every step but the slot shows the notice above it; the slot shows it beside the grid. */
const INLINE_NOTICE: readonly Step[] = ['slot'];

function Booking({ kind, graphqlUrl, appUrl, homeUrl, copy, captchaCopy }: Readonly<MeetingBookingProps>) {
  const flowApi = useBookingFlow(graphqlUrl, kind, copy);
  const view = bookingView(kind, flowApi, copy, INLINE_NOTICE);

  if (view.done) return <DoneStep {...view.done} copy={copy} appUrl={appUrl} homeUrl={homeUrl} />;

  return (
    <div>
      <Progress steps={view.steps} current={view.current} copy={copy} />
      {view.hasAccountNote ? (
        <p className="mb-4 rounded-2xl bg-primary-light p-3 text-sm text-ink" role="status">
          {copy.hasAccount}
        </p>
      ) : null}
      {view.notice ? (
        <p role="alert" className="mb-4 rounded-2xl bg-primary-light p-3 text-sm font-semibold text-ink">
          {view.notice}
        </p>
      ) : null}
      {view.busyLabel ? (
        <p className="mb-4 flex items-center gap-2 text-sm text-ink-soft" role="status">
          <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
          {view.busyLabel}
        </p>
      ) : null}
      <AnimatePresence mode="wait">{view.resolving ? null : renderStep(flowApi.step, { kind, graphqlUrl, copy, captchaCopy, flowApi, back: view.back })}</AnimatePresence>
    </div>
  );
}

/**
 * The Earn with Duncit meeting booking — the island each role page hydrates.
 * Its own error boundary means a crash here never takes the page down, and
 * `reducedMotion="user"` honours the visitor's system setting for every
 * animation inside.
 */
export default function MeetingBooking(props: Readonly<MeetingBookingProps>) {
  return (
    <BookingBoundary copy={props.copy} contactUrl={`${props.mainSiteUrl}/contact`}>
      <MotionConfig reducedMotion="user">
        <Booking {...props} />
      </MotionConfig>
    </BookingBoundary>
  );
}
