import type { BookingCopy } from '../copy';
import { previousStep, progressIndex, progressSteps, type Step } from '../flow';
import type { MeetingKind } from '../operations';
import type { BookingFlowApi } from './useBookingFlow';

/**
 * What the booking around the steps shows for the flow's current state: the
 * progress, the way back from each step, the confirmation once booked, the
 * notice, the busy line and the "you already have an account" note.
 *
 * `inlineNoticeSteps` are the steps that show the notice beside the box it is
 * about, so the booking does not repeat it above them.
 *
 * A plain function of the flow (not a hook), so a test can hand the booking
 * any flow state through `useBookingFlow`.
 */
export function bookingView(kind: MeetingKind, flowApi: BookingFlowApi, copy: BookingCopy, inlineNoticeSteps: readonly Step[]) {
  const { flow, step, busy, notice, booking } = flowApi;
  const steps = progressSteps(kind, flow);
  const back = (from: Step) => {
    const target = previousStep(kind, flow, from);
    return target ? () => flowApi.goTo(target) : null;
  };
  // A freelancer's survey is looked up before anything else shows.
  const resolving = busy && step === 'slot' && !flow.emailToken;
  const busyLabel = resolving ? copy.loading : copy.booking;

  return {
    steps,
    current: progressIndex(steps, step),
    back,
    resolving,
    done: step === 'done' && booking && flow.details ? { booking, slot: flow.slot, email: flow.details.email } : null,
    notice: notice && !inlineNoticeSteps.includes(step) ? notice : null,
    busyLabel: busy && step !== 'category' ? busyLabel : null,
    hasAccountNote: flow.hasAccount && !!flow.details?.create_account,
  };
}
