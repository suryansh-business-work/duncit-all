import { Schema, model, type Types } from 'mongoose';
import { LINK_KINDS, NOTES_STATUSES, NOTETAKER_SOURCES, NOTETAKER_STATUSES, type NotesStatus, type NotetakerLinkKind, type NotetakerSource, type NotetakerStatus } from './notetaker.constants';

export interface NotetakerActionItem {
  text: string;
  owner: string;
  due: string;
  done: boolean;
}

export interface NotetakerNotes {
  summary: string;
  decisions: string[];
  action_items: NotetakerActionItem[];
  blockers: string[];
  requirements: string[];
  objections: string[];
  commitments: string[];
  follow_ups: string[];
  completed_work: string[];
  outputs: string[];
}

/** One recorded piece of the meeting (the worker cuts the audio every segment_seconds). */
export interface NotetakerSegment {
  index: number;
  /** Where the piece starts in the meeting. */
  start_ms: number;
  seconds: number;
  /** `vps-private:<name>` while the audio is kept; empty once deleted. */
  file_id: string;
  status: 'STORED' | 'TRANSCRIBING' | 'DONE' | 'FAILED';
  transcript_id: string;
  error: string;
  audio_deleted_at: Date | null;
}

export interface NotetakerEvent {
  at: Date;
  action: string;
  by: string;
  note: string;
}

export interface NotetakerMeetingFields {
  source: NotetakerSource;
  title: string;
  meeting_url: string;
  bot_name: string;
  status: NotetakerStatus;
  failure_code: string;
  failure_reason: string;
  auto_join: boolean;
  scheduled_at: Date | null;
  /** The worker session the bot runs in (one per join attempt). */
  session_id: string;
  join_attempts: number;
  stop_requested: boolean;
  started_at: Date | null;
  admitted_at: Date | null;
  ended_at: Date | null;
  duration_seconds: number | null;
  participants: number | null;
  language: string;
  link: { kind: NotetakerLinkKind; entity_type: string; entity_id: string; label: string } | null;
  owner_id: Types.ObjectId;
  owner_name: string;
  consent_confirmed_by: string;
  consent_confirmed_at: Date | null;
  segments: NotetakerSegment[];
  notes: NotetakerNotes | null;
  notes_status: NotesStatus;
  notes_error: string;
  reviewed_by: string;
  reviewed_at: Date | null;
  crm_activity_id: string;
  calendar_event_id: string;
  /** Cancelled because the calendar event was: it comes back if the event does. */
  calendar_cancelled: boolean;
  /** The meeting whose bot covers this one's call; null when this meeting has its own. */
  shared_from: Types.ObjectId | null;
  /** The owner was told why it was not recorded. */
  failure_alerted_at: Date | null;
  /** The sign-in was checked ahead of this meeting. */
  login_checked_at: Date | null;
  events: NotetakerEvent[];
  created_at: Date;
  updated_at: Date;
}

export type LeanNotetakerMeeting = NotetakerMeetingFields & { _id: Types.ObjectId };

const actionItemSchema = new Schema<NotetakerActionItem>(
  { text: { type: String, required: true }, owner: { type: String, default: '' }, due: { type: String, default: '' }, done: { type: Boolean, default: false } },
  { _id: false }
);

const notesSchema = new Schema<NotetakerNotes>(
  {
    summary: { type: String, default: '' },
    decisions: { type: [String], default: [] },
    action_items: { type: [actionItemSchema], default: [] },
    blockers: { type: [String], default: [] },
    requirements: { type: [String], default: [] },
    objections: { type: [String], default: [] },
    commitments: { type: [String], default: [] },
    follow_ups: { type: [String], default: [] },
    completed_work: { type: [String], default: [] },
    outputs: { type: [String], default: [] },
  },
  { _id: false }
);

const segmentSchema = new Schema<NotetakerSegment>(
  {
    index: { type: Number, required: true },
    start_ms: { type: Number, default: 0 },
    seconds: { type: Number, default: 0 },
    file_id: { type: String, default: '' },
    status: { type: String, enum: ['STORED', 'TRANSCRIBING', 'DONE', 'FAILED'], default: 'STORED' },
    transcript_id: { type: String, default: '' },
    error: { type: String, default: '' },
    audio_deleted_at: { type: Date, default: null },
  },
  { _id: false }
);

const eventSchema = new Schema<NotetakerEvent>(
  { at: { type: Date, required: true }, action: { type: String, required: true }, by: { type: String, default: 'system' }, note: { type: String, default: '' } },
  { _id: false }
);

const meetingSchema = new Schema<NotetakerMeetingFields>(
  {
    source: { type: String, enum: NOTETAKER_SOURCES, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    meeting_url: { type: String, required: true },
    bot_name: { type: String, required: true },
    status: { type: String, enum: NOTETAKER_STATUSES, default: 'SCHEDULED', index: true },
    failure_code: { type: String, default: '' },
    failure_reason: { type: String, default: '' },
    auto_join: { type: Boolean, default: true },
    scheduled_at: { type: Date, default: null },
    session_id: { type: String, default: '' },
    join_attempts: { type: Number, default: 0 },
    stop_requested: { type: Boolean, default: false },
    started_at: { type: Date, default: null },
    admitted_at: { type: Date, default: null },
    ended_at: { type: Date, default: null },
    duration_seconds: { type: Number, default: null },
    participants: { type: Number, default: null },
    language: { type: String, default: 'mixed' },
    link: {
      type: new Schema(
        { kind: { type: String, enum: LINK_KINDS, required: true }, entity_type: { type: String, default: '' }, entity_id: { type: String, required: true }, label: { type: String, default: '' } },
        { _id: false }
      ),
      default: null,
    },
    owner_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    owner_name: { type: String, default: '' },
    consent_confirmed_by: { type: String, default: '' },
    consent_confirmed_at: { type: Date, default: null },
    segments: { type: [segmentSchema], default: [] },
    notes: { type: notesSchema, default: null },
    notes_status: { type: String, enum: NOTES_STATUSES, default: 'NONE' },
    notes_error: { type: String, default: '' },
    reviewed_by: { type: String, default: '' },
    reviewed_at: { type: Date, default: null },
    crm_activity_id: { type: String, default: '' },
    calendar_event_id: { type: String, default: '' },
    calendar_cancelled: { type: Boolean, default: false },
    shared_from: { type: Schema.Types.ObjectId, ref: 'NotetakerMeeting', default: null, index: true },
    failure_alerted_at: { type: Date, default: null },
    login_checked_at: { type: Date, default: null },
    events: { type: [eventSchema], default: [] },
  },
  { collection: 'notetaker_meetings', minimize: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

meetingSchema.index({ source: 1, created_at: -1 });
meetingSchema.index({ status: 1, scheduled_at: 1 });
meetingSchema.index({ 'link.entity_id': 1 }, { sparse: true });
// One meeting per calendar event and owner: a calendar read twice adds nothing twice.
meetingSchema.index({ owner_id: 1, source: 1, calendar_event_id: 1 }, { unique: true, partialFilterExpression: { calendar_event_id: { $gt: '' } } });

export const NotetakerMeetingModel = model<NotetakerMeetingFields>('NotetakerMeeting', meetingSchema);
