import type { CrmTone } from '@duncit/utils';
import { formatElapsedMs } from '@duncit/datetime';

import type {
  NotetakerBucket,
  NotetakerDeliveryStatus,
  NotetakerStatus,
} from '@/generated/graphql/graphql';

export {
  isNotetakerInCall as isInCall,
  notetakerDeliveryActions as deliveryActions,
  shouldPollNotetakerDeliveries as shouldPollDeliveries,
  notetakerMeetingActions as meetingActions,
  shouldPollNotetakerMeeting as shouldPoll,
  type NotetakerMeetingActions as MeetingActions,
  type NotetakerMeetingFacts as MeetingFacts,
} from '@duncit/utils';

/**
 * How a meeting reads on the phone. What it allows (meetingActions, shouldPoll)
 * comes from @duncit/utils, the same rules the portal's @duncit/notetaker uses.
 */

/** The portal's meeting tabs, in its order. */
export const NOTETAKER_BUCKETS: readonly NotetakerBucket[] = [
  'UPCOMING',
  'LIVE',
  'COMPLETED',
  'FAILED',
];

/** The Live tab and a busy meeting are read again this often. */
export const LIVE_POLL_MS = 5000;

const TONE: Record<NotetakerStatus, CrmTone> = {
  SCHEDULED: 'info',
  QUEUED: 'info',
  JOINING: 'warning',
  WAITING_ADMISSION: 'warning',
  RECORDING: 'error',
  PROCESSING: 'info',
  COMPLETED: 'success',
  FAILED: 'error',
  CANCELLED: 'default',
};

const DELIVERY_TONE: Record<NotetakerDeliveryStatus, CrmTone> = {
  PENDING: 'info',
  SENDING: 'warning',
  SENT: 'success',
  FAILED: 'error',
  SKIPPED: 'default',
  CANCELLED: 'default',
};

/** A delivery's chip colour, as the portal's Deliveries tab shows it. */
export const deliveryTone = (status: NotetakerDeliveryStatus): CrmTone => DELIVERY_TONE[status];

/** A status chip's colour, as the portal's chip shows it. */
export const statusTone = (status: NotetakerStatus): CrmTone => TONE[status];

/** Seconds recorded as "1h 5m" / "12m" / "40s"; null when the bot recorded nothing yet. */
export const durationText = (seconds: number | null | undefined): string | null =>
  seconds ? formatElapsedMs(seconds * 1000) : null;
