import type { StatusColorMap } from '@duncit/ui';
import { formatElapsedMs } from '@duncit/app-settings';
export {
  isNotetakerInCall as isInCall,
  notetakerClockOf as clockOf,
  notetakerDeliveryActions as deliveryActions,
  notetakerExportFileOf as exportFileOf,
  notetakerMeetingActions as meetingActions,
  shouldPollNotetakerDeliveries as shouldPollDeliveries,
  shouldPollNotetakerMeeting as shouldPoll,
  type NotetakerMeetingActions as MeetingActions,
} from '@duncit/utils';

/**
 * How a meeting reads in the portals. What it allows (meetingActions, shouldPoll,
 * …) lives in @duncit/utils, shared with the Duncit CRM app.
 */

export const STATUS_COLORS: StatusColorMap = {
  SCHEDULED: 'info',
  QUEUED: 'info',
  JOINING: 'warning',
  WAITING_ADMISSION: 'warning',
  RECORDING: 'error',
  PROCESSING: 'secondary',
  COMPLETED: 'success',
  FAILED: 'error',
  CANCELLED: 'default',
};

export const DELIVERY_STATUS_COLORS: StatusColorMap = {
  PENDING: 'info',
  SENDING: 'warning',
  SENT: 'success',
  FAILED: 'error',
  SKIPPED: 'default',
  CANCELLED: 'default',
};

export const NOTES_STATUS_COLORS: StatusColorMap = {
  NONE: 'default',
  GENERATING: 'secondary',
  READY: 'success',
  FAILED: 'error',
};

/** Seconds recorded as "1h 5m" / "12m" / "40s"; null when the bot recorded nothing yet. */
export const durationText = (seconds: number | null | undefined): string | null => (seconds ? formatElapsedMs(seconds * 1000) : null);

