import type { BookingCopy } from './copy';
import type { Step } from './flow';
import type { Booking } from './operations';
import { describeSlot } from './slots';

/**
 * What the booking's screens show, worked out once so the Tailwind island and
 * the MUI page put the same words and numbers on screen.
 */

/** The label a counted step carries on the progress bar; the two code steps share "Verify". */
export function progressLabel(step: Step, copy: BookingCopy): string {
  const labels: Partial<Record<Step, string>> = {
    category: copy.stepCategory,
    survey: copy.stepSurvey,
    slot: copy.stepSlot,
    details: copy.stepDetails,
  };
  return labels[step] ?? copy.stepVerify;
}

/** "Step `position` of `total`" for the step at `current`, never past the last counted step, and that step's label. */
export function progressPosition(steps: readonly Step[], current: number, copy: BookingCopy) {
  const total = steps.length;
  const position = Math.min(current + 1, total);
  return { position, total, label: progressLabel(steps[position - 1], copy) };
}

/** The confirmation's facts: when the call is (the server's time first) and whether an account holds the booking. */
export function doneSummary(booking: Booking, slot: string) {
  return {
    when: describeSlot(booking.meeting.requested_at ?? slot),
    withAccount: booking.booked_as !== 'GUEST',
  };
}
