import { AnimatePresence, MotionConfig } from 'motion/react';
import type { CaptchaCopy } from '@duncit/captcha';
import { BookingBoundary } from './BookingBoundary';
import type { BookingCopy } from './copy';
import { DoneStep } from './DoneStep';
import { previousStep, progressIndex, progressSteps, type Step } from './flow';
import type { MeetingKind } from './operations';
import { Progress } from './Progress';
import { renderStep } from './stepView';
import { useBookingFlow } from './useBookingFlow';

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

function Booking({ kind, graphqlUrl, mainSiteUrl, appUrl, homeUrl, copy, captchaCopy }: Readonly<MeetingBookingProps>) {
  const flowApi = useBookingFlow(graphqlUrl, kind, copy);
  const { flow, step, busy, notice, booking } = flowApi;
  const steps = progressSteps(kind, flow);
  const back = (from: Step) => {
    const target = previousStep(kind, flow, from);
    return target ? () => flowApi.goTo(target) : null;
  };

  if (step === 'done' && booking && flow.details) {
    return <DoneStep booking={booking} slot={flow.slot} email={flow.details.email} copy={copy} appUrl={appUrl} homeUrl={homeUrl} />;
  }

  // A freelancer's survey is looked up before anything else shows.
  const resolving = busy && step === 'slot' && !flow.emailToken;
  const showNotice = notice && step !== 'slot';

  return (
    <div>
      <Progress steps={steps} current={progressIndex(steps, step)} copy={copy} />
      {flow.hasAccount && flow.details?.create_account ? (
        <p className="mb-4 rounded-2xl bg-primary-light p-3 text-sm text-ink" role="status">
          {copy.hasAccount}
        </p>
      ) : null}
      {showNotice ? (
        <p role="alert" className="mb-4 rounded-2xl bg-primary-light p-3 text-sm font-semibold text-ink">
          {notice}
        </p>
      ) : null}
      {busy && step !== 'category' ? (
        <p className="mb-4 flex items-center gap-2 text-sm text-ink-soft" role="status">
          <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
          {resolving ? copy.loading : copy.booking}
        </p>
      ) : null}
      <AnimatePresence mode="wait">{resolving ? null : renderStep(step, { kind, graphqlUrl, mainSiteUrl, copy, captchaCopy, flowApi, back })}</AnimatePresence>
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
