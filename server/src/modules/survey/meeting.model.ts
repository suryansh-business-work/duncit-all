import { Schema, model, InferSchemaType, Types, type Document } from 'mongoose';
import { SURVEY_KINDS } from './survey.model';

/**
 * Onboarding meeting request — raised by a user right after the venue/host
 * onboarding survey, then scheduled/tracked by onboarding staff (calendar +
 * tables in the Onboarding portal). Every submission is a NEW immutable record
 * (full request history per user/kind); the LATEST row drives the user's Earn
 * card, while the Onboarding portal lists every row for audit.
 */
export const MEETING_STATUSES = ['REQUESTED', 'SCHEDULED', 'DONE', 'CANCELLED'] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

/**
 * Admin-approval state of the post-meeting feedback. NONE until staff send
 * feedback (PENDING), then flipped by the Admin console's Approve/Deny inbox.
 */
export const MEETING_APPROVAL_STATUSES = ['NONE', 'PENDING', 'APPROVED', 'DENIED'] as const;
export type MeetingApprovalStatus = (typeof MEETING_APPROVAL_STATUSES)[number];

/** Where the request came from. WHATSAPP/API/CRM/MCP arrive through the onboarding engine. */
export const MEETING_SOURCES = ['APP', 'WEBSITE', 'WHATSAPP', 'API', 'CRM', 'MCP'] as const;
export type MeetingSource = (typeof MEETING_SOURCES)[number];

/** A website booking made without an account. The email is always proved by a code. */
const guestSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone_extension: { type: String, default: '' },
    phone_number: { type: String, default: '' },
  },
  { _id: false }
);

const guestAnswerSchema = new Schema(
  {
    qid: { type: String, required: true },
    label: { type: String, required: true },
    answer: { type: String, default: '' },
  },
  { _id: false }
);

const meetingSchema = new Schema(
  {
    /** Human-readable request id shown in the apps + onboarding tables
     * (DUN-VEN-/DUN-HOST-/DUN-BRAND-000001). Minted fresh for every new request
     * cycle — a re-request after Cancelled/Denied gets a NEW id (never reused);
     * only reused while the current request is still active (Requested/Scheduled). */
    request_no: { type: String, default: null, index: true },
    kind: { type: String, enum: SURVEY_KINDS, required: true, index: true },
    /** The applicant's account. Null only for a website GUEST booking (see
     * `guest`), until approval links it to the account behind that email. */
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    /** Where the request was raised: the apps' gate, or the Earn with Duncit website. */
    source: { type: String, enum: MEETING_SOURCES, default: 'APP' },
    /** Who a website guest is: the proved email, and the name + number they typed. */
    guest: { type: guestSchema, default: null },
    /** The survey answers a guest gave, with each question's label as it read
     * then — a guest has no account to hang a SurveyResponse on. */
    guest_survey_answers: { type: [guestAnswerSchema], default: [] },
    /** Taxonomy the applicant chose in the gate (drives the schedule listing). */
    super_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    sub_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    /** When the user is available / proposed. */
    requested_at: { type: Date, required: true },
    /** When onboarding actually scheduled it (set by staff). */
    scheduled_at: { type: Date, default: null, index: true },
    /** Video-call / meeting URL added by onboarding staff when scheduling. */
    meeting_link: { type: String, default: null },
    status: { type: String, enum: MEETING_STATUSES, default: 'REQUESTED', index: true },
    /** Why onboarding staff cancelled it (e.g. survey not satisfying). */
    cancel_reason: { type: String, default: null },
    /** True when a CANCELLED row was rejected by onboarding staff (shown as
     * "Rejected"); false for a user self-cancel or a reschedule supersede
     * (shown as "Cancelled"). Only meaningful when status === 'CANCELLED'. */
    cancelled_by_staff: { type: Boolean, default: false },
    /** Soft-hidden from the onboarding calendar (Outlook "remove from my
     * calendar" on a cancelled meeting) — the record is kept for audit. */
    dismissed: { type: Boolean, default: false },
    notes: { type: String, default: null },
    contact_name: { type: String, default: null },
    contact_phone: { type: String, default: null },
    created_by: { type: String, default: null },
    /** One-time reschedule guard — incremented each time the user reschedules. */
    reschedule_count: { type: Number, default: 0 },
    /** Why the user rescheduled / self-cancelled (mandatory in the apps). */
    reschedule_reason: { type: String, default: null },
    /** Admin-approval state of the interviewer's post-meeting feedback. */
    approval_status: { type: String, enum: MEETING_APPROVAL_STATUSES, default: 'NONE', index: true },
    /** The interviewer's feedback, captured when "Send feedback" is submitted. */
    feedback: { type: String, default: null },
    feedback_sent_at: { type: Date, default: null },
    /** The slot (scheduled_at) the applicant was last reminded about — so a
     * meeting is reminded once per slot, and again only if it moves. */
    reminded_for: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// Request HISTORY: many rows per user/kind (never overwritten). Non-unique
// index optimised for "latest row for a user+kind" lookups (Earn card state).
meetingSchema.index({ user_id: 1, kind: 1, created_at: -1 });
// A guest's latest row per kind, found by the proved email (re-apply guard and
// linking the row to an account at approval). Sparse: app rows carry no guest.
meetingSchema.index({ 'guest.email': 1, kind: 1, created_at: -1 }, { sparse: true });
// The same, by the WhatsApp number a guest typed: the website's live check
// refuses a returning guest who changed only their email.
meetingSchema.index({ 'guest.phone_number': 1, 'guest.phone_extension': 1, kind: 1, created_at: -1 }, { sparse: true });

export type MeetingDoc = InferSchemaType<typeof meetingSchema> & { _id: Types.ObjectId };
export const MeetingModel = model('OnboardingMeeting', meetingSchema);

/** Per-kind human-readable request-id prefixes (Venue / Host / Brand-Seller). */
const MEETING_REQUEST_PREFIX: Record<string, string> = {
  VENUE: 'DUN-VEN',
  HOST: 'DUN-HOST',
  ECOMM: 'DUN-BRAND',
  CLUB_ADMIN: 'DUN-CLUB',
  FREELANCER: 'DUN-FRL',
};

// Atomic sequential counter per kind (pattern: hostRequest.nextHostRequestNo).
interface IMeetingRequestCounter extends Document {
  singleton_key: string;
  seq: number;
}

const meetingRequestCounterSchema = new Schema<IMeetingRequestCounter>({
  singleton_key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

export const MeetingRequestCounterModel = model<IMeetingRequestCounter>(
  'MeetingRequestCounter',
  meetingRequestCounterSchema,
);

/** Generates the next request id for a kind, e.g. `DUN-VEN-000001`. */
export async function nextMeetingRequestNo(kind: string): Promise<string> {
  const prefix = MEETING_REQUEST_PREFIX[kind] ?? 'DUN-REQ';
  const doc = await MeetingRequestCounterModel.findOneAndUpdate(
    { singleton_key: `meeting_request_${kind}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return `${prefix}-${String(doc.seq).padStart(6, '0')}`;
}

/**
 * Global onboarding-meeting availability — a single document edited from the
 * Onboarding portal. Drives which bookable slots the gate's meeting step
 * offers. Times are wall-clock 'HH:mm' at the configured fixed UTC offset
 * (default IST, +330 minutes).
 */
const meetingAvailabilitySchema = new Schema(
  {
    /** Working days, JS getDay() numbering: 0=Sun … 6=Sat. */
    week_days: { type: [Number], default: [1, 2, 3, 4, 5, 6] },
    start_time: { type: String, default: '10:00' },
    end_time: { type: String, default: '17:00' },
    slot_minutes: { type: Number, default: 30 },
    /** How many days ahead users can book. */
    horizon_days: { type: Number, default: 7 },
    timezone_offset_minutes: { type: Number, default: 330 },
    /** Hours before a scheduled meeting the applicant is reminded of it over
     * email and WhatsApp. 0 switches the reminder off. */
    reminder_lead_hours: { type: Number, default: 2, min: 0, max: 72 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export type MeetingAvailabilityDoc = InferSchemaType<typeof meetingAvailabilitySchema> & {
  _id: Types.ObjectId;
};
export const MeetingAvailabilityModel = model('MeetingAvailability', meetingAvailabilitySchema);

/**
 * Onboarding-team holidays / leave days. A holiday blocks bookable slots on that
 * calendar day and is shown on the onboarding calendar. `date` is the wall-clock
 * (IST) day as 'YYYY-MM-DD'; one entry per day.
 */
export const HOLIDAY_TYPES = ['PUBLIC_HOLIDAY', 'OFFICE_HOLIDAY', 'OFFICIAL_LEAVE'] as const;
export type HolidayType = (typeof HOLIDAY_TYPES)[number];

const meetingHolidaySchema = new Schema(
  {
    date: { type: String, required: true, unique: true },
    name: { type: String, default: '' },
    type: { type: String, enum: HOLIDAY_TYPES, default: 'PUBLIC_HOLIDAY' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

export type MeetingHolidayDoc = InferSchemaType<typeof meetingHolidaySchema> & { _id: Types.ObjectId };
export const MeetingHolidayModel = model('MeetingHoliday', meetingHolidaySchema);
