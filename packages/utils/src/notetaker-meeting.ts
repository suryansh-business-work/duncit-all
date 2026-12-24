/**
 * The server's Notetaker enums. Written here rather than imported from
 * @duncit/gql-types: the native apps also compile this package and do not
 * install gql-types.
 */
type NotetakerDeliveryStatus = 'CANCELLED' | 'FAILED' | 'PENDING' | 'SENDING' | 'SENT' | 'SKIPPED';
type NotetakerExportFormat = 'MARKDOWN' | 'TEXT';
type NotetakerLinkKind = 'CRM_LEAD' | 'ONBOARDING_MEETING';
type NotetakerNotesStatus = 'FAILED' | 'GENERATING' | 'NONE' | 'READY';
type NotetakerStatus =
  | 'CANCELLED'
  | 'COMPLETED'
  | 'FAILED'
  | 'JOINING'
  | 'PROCESSING'
  | 'QUEUED'
  | 'RECORDING'
  | 'SCHEDULED'
  | 'WAITING_ADMISSION';

/**
 * Meeting Notetaker: what a meeting allows, decided once for the portals
 * (@duncit/notetaker) and the Duncit CRM app. The server checks every action
 * again; this only decides which buttons are worth showing.
 */

/** What the rules read of a meeting. */
export interface NotetakerMeetingFacts {
  status: NotetakerStatus;
  notes_status: NotetakerNotesStatus;
  transcript_ready: boolean;
  reviewed_at?: string | null;
  notes?: object | null;
  link?: { kind: NotetakerLinkKind } | null;
}

export interface NotetakerMeetingActions {
  stop: boolean;
  cancel: boolean;
  joinNow: boolean;
  retry: boolean;
  regenerate: boolean;
  exportable: boolean;
  /** 'crm' = saved to the linked lead's activity as well; null = nothing to review. */
  review: 'crm' | 'plain' | null;
  remove: boolean;
}

/** The bot is in the call or on its way into it. */
const IN_CALL: ReadonlySet<NotetakerStatus> = new Set<NotetakerStatus>(['JOINING', 'WAITING_ADMISSION', 'RECORDING']);
/** Not joined yet. */
const UPCOMING: ReadonlySet<NotetakerStatus> = new Set<NotetakerStatus>(['SCHEDULED', 'QUEUED']);

export const isNotetakerInCall = (status: NotetakerStatus): boolean => IN_CALL.has(status);

/**
 * What a meeting offers in its state. Only a meeting linked to a CRM lead is
 * saved to the lead's activity on review; the server allows that link only for
 * meetings scheduled from the CRM.
 */
export function notetakerMeetingActions(meeting: Readonly<NotetakerMeetingFacts>): NotetakerMeetingActions {
  const { status, notes_status: notesStatus } = meeting;
  let review: NotetakerMeetingActions['review'] = null;
  if (notesStatus === 'READY' && !meeting.reviewed_at) review = meeting.link?.kind === 'CRM_LEAD' ? 'crm' : 'plain';
  return {
    stop: isNotetakerInCall(status),
    cancel: UPCOMING.has(status),
    joinNow: status === 'SCHEDULED',
    retry: status === 'FAILED' || notesStatus === 'FAILED',
    regenerate: status === 'COMPLETED' && meeting.transcript_ready && notesStatus !== 'GENERATING',
    exportable: meeting.transcript_ready || meeting.notes != null,
    review,
    // A meeting being recorded or transcribed is stopped first.
    remove: !isNotetakerInCall(status) && status !== 'PROCESSING',
  };
}

/** Whether a meeting is worth reading again: the bot is busy or the notes are being written. */
export const shouldPollNotetakerMeeting = (meeting: Pick<NotetakerMeetingFacts, 'status' | 'notes_status'>): boolean =>
  isNotetakerInCall(meeting.status) || meeting.status === 'PROCESSING' || meeting.notes_status === 'GENERATING';

const pad = (value: number): string => String(value).padStart(2, '0');

/** A transcript line's start: m:ss, or h:mm:ss past the hour. */
export function notetakerClockOf(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

const EXPORT_FILES: Record<NotetakerExportFormat, { extension: string; mime: string }> = {
  MARKDOWN: { extension: 'md', mime: 'text/markdown' },
  TEXT: { extension: 'txt', mime: 'text/plain' },
};

/** The file an export is saved as. Named by the meeting, never by its title (which may hold anything). */
export function notetakerExportFileOf(meetingId: string, format: NotetakerExportFormat): { filename: string; mime: string } {
  const { extension, mime } = EXPORT_FILES[format];
  return { filename: `notetaker-${meetingId}.${extension}`, mime };
}

/** What a message sent to others (a send rule's delivery) allows. The server checks it again. */
export interface NotetakerDeliveryActions {
  retry: boolean;
  cancel: boolean;
}

/** A message that is neither waiting nor on its way can be sent again; only one still waiting can be cancelled. */
export const notetakerDeliveryActions = (status: NotetakerDeliveryStatus): NotetakerDeliveryActions => ({
  retry: status !== 'PENDING' && status !== 'SENDING',
  cancel: status === 'PENDING',
});

/** Whether a list of deliveries is worth reading again: one is waiting or on its way. */
export const shouldPollNotetakerDeliveries = (rows: ReadonlyArray<{ status: NotetakerDeliveryStatus }>): boolean =>
  rows.some((row) => row.status === 'PENDING' || row.status === 'SENDING');
