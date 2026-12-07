import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import {
  MeetingAvailabilityModel,
  MeetingHolidayModel,
  MeetingModel,
  nextMeetingRequestNo,
  type MeetingAvailabilityDoc,
  type HolidayType,
  type MeetingSource,
  type MeetingStatus,
} from './meeting.model';
import { UserModel } from '@modules/access/user/user.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { leadSurveyService } from './leadSurvey.service';
import type { SurveyKind } from './survey.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { aiValidateMeetingReason } from '@modules/moderation/moderation.ai';
import { notifyEvent, type NotifyInput } from '@services/notify/notify.service';
import {
  sendMeetingCancelledEmail,
  sendMeetingScheduledAdminEmail,
  sendMeetingRescheduledEmail,
  sendMeetingUpdatedEmail,
} from '@services/email/email.service';
import { openWaCarries } from './integration/onboardingChannels';
import { withSlotLock } from './integration/onboardingSlotLock';
import type { OnboardingEvent, OnboardingSource } from './integration/onboardingIntegration.constants';
import type { MeetingLike } from './integration/onboardingEvents';

/** Where a meeting notification deep-links to — the Earn surface holds the
 * meeting card with its full details on every client. */
const MEETING_DEEP_LINK = '/earn';

const iso = (v: any) => (v instanceof Date ? v.toISOString() : v ?? null);
const oid = (v?: string | null) => (v ? new Types.ObjectId(v) : null);

/** Exact copy both clients show under the AI-monitored reason field. */
const INVALID_REASON_MESSAGE = 'Please enter a valid reason related to your reschedule/cancellation request.';

const invalidReason = () => new GraphQLError(INVALID_REASON_MESSAGE, { extensions: { code: 'BAD_USER_INPUT' } });

const normalizeReason = (v: string) => v.trim().replaceAll(/\s+/g, ' ').toLowerCase();

/**
 * AI Monitoring gate for the reason a user types when cancelling or
 * rescheduling their onboarding meeting. Rejects blank input, an exact repeat
 * of a reason this user already submitted, and text the AI judges as not a
 * genuine cancel/reschedule reason. The AI receives ONLY the reason text and
 * fails open, so an AI outage never blocks the action itself.
 */
async function assertValidMeetingReason(who: MeetingApplicant, reason?: string | null): Promise<string> {
  const trimmed = reason?.trim() ?? '';
  if (!trimmed) throw invalidReason();
  const owner = 'userId' in who ? { user_id: new Types.ObjectId(who.userId) } : { user_id: null, 'guest.email': who.guestEmail };
  const previous = await MeetingModel.find(
    { ...owner, $or: [{ cancel_reason: { $ne: null } }, { reschedule_reason: { $ne: null } }] },
    { cancel_reason: 1, reschedule_reason: 1 },
  ).sort({ created_at: -1 }).limit(20).lean();
  const norm = normalizeReason(trimmed);
  const isDuplicate = previous.some(
    (m) => normalizeReason(m.cancel_reason ?? '') === norm || normalizeReason(m.reschedule_reason ?? '') === norm,
  );
  if (isDuplicate) throw invalidReason();
  if (!(await aiValidateMeetingReason(trimmed))) throw invalidReason();
  return trimmed;
}

const pub = (doc: any, names?: Map<string, { name: string; email: string }>, catNames?: Map<string, string>) => {
  if (!doc) return null;
  const o = doc.toObject ? doc.toObject() : doc;
  const u = names?.get(String(o.user_id));
  const cat = (id: any) => (id && catNames ? catNames.get(String(id)) ?? null : null);
  return {
    id: String(o._id),
    request_no: o.request_no ?? null,
    kind: o.kind,
    user_id: o.user_id ? String(o.user_id) : null,
    // A website guest has no account yet: the name and proved email they booked with.
    user_name: u?.name ?? o.guest?.name ?? null,
    user_email: u?.email ?? o.guest?.email ?? null,
    source: o.source,
    is_guest: !o.user_id,
    guest_survey_answers: o.guest_survey_answers.map((a: GuestSurveyAnswer) => ({ qid: a.qid, label: a.label, answer: a.answer })),
    super_category_name: cat(o.super_category_id),
    category_name: cat(o.category_id),
    sub_category_name: cat(o.sub_category_id),
    reschedule_count: o.reschedule_count ?? 0,
    requested_at: iso(o.requested_at),
    scheduled_at: iso(o.scheduled_at),
    meeting_link: o.meeting_link ?? null,
    status: o.status ?? 'REQUESTED',
    cancel_reason: o.cancel_reason ?? null,
    cancelled_by_staff: !!o.cancelled_by_staff,
    dismissed: !!o.dismissed,
    notes: o.notes ?? null,
    contact_name: o.contact_name ?? null,
    contact_phone: o.contact_phone ?? null,
    approval_status: o.approval_status ?? 'NONE',
    feedback: o.feedback ?? null,
    created_at: iso(o.created_at),
    updated_at: iso(o.updated_at),
  };
};

/**
 * `pub` for a SINGLE doc with its joined display fields resolved.
 *
 * Mutations return the same field set the tables select, and clients normalise
 * the payload by id — so returning a bare `pub(doc)` (name/email/category all
 * null, because those come from the caller's maps) merges nulls over the cached
 * row and blanks the Requester and Category cells until the next fetch. Every
 * mutation returns through here instead.
 */
async function pubJoined(doc: any) {
  if (!doc) return null;
  try {
    const [names, catNames] = await Promise.all([userMap([String(doc.user_id)]), categoryNameMap([doc])]);
    return pub(doc, names, catNames);
  } catch (err) {
    // Callers reach here AFTER their save, so these two reads must never fail
    // the mutation — that is the very failure this helper exists to prevent.
    // Degrading to the unjoined payload only blanks the display-only name and
    // category until the client's next fetch.
    logs.server.error('meeting', 'pubJoined', {
      error: err,
      msg: 'resolving joined meeting fields failed',
      meetingId: String(doc._id),
    });
    return pub(doc);
  }
}

/**
 * What a notification needs about the applicant: the display name and address
 * the emails use, plus the account row itself — the WhatsApp funnel reads the
 * number off `auth.phone` / `communication.whatsapp`, so those fields have to
 * survive the projection or every send silently skips for "No WhatsApp number".
 */
interface MeetingRecipient {
  name: string;
  email: string;
  /** The account, when there is one. A website guest has none. */
  user?: NotifyInput['user'];
  /** A guest's typed number, sent as the funnel's explicit destination. */
  destination?: string;
}

/** Batch-resolve display name, email and account for the given user ids.
 * Blank ids (a guest row's null user_id read as a string) are dropped, so a
 * table holding guests never asks Mongo to cast "null" to an ObjectId. */
async function userMap(ids: string[]): Promise<Map<string, MeetingRecipient>> {
  const unique = [...new Set(ids)].filter((id) => Types.ObjectId.isValid(id));
  if (unique.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: unique } }).select('profile.first_name profile.last_name auth.email auth.phone communication.whatsapp').lean();
  return new Map(
    users.map((u: any) => [
      String(u._id),
      {
        name: [u.profile?.first_name, u.profile?.last_name].filter(Boolean).join(' ') || u.auth?.email || 'User',
        email: u.auth?.email ?? '',
        user: u,
      },
    ]),
  );
}

/** A guest's WhatsApp number as one dialable string (the booking requires it). */
const guestPhone = (guest: { phone_extension: string; phone_number: string }) => `${guest.phone_extension}${guest.phone_number}`;

/**
 * Who a meeting's notifications go to: the account behind it, or — for a
 * website guest with no account yet — the proved email and the typed number.
 */
async function applicantOf(doc: MeetingParty): Promise<MeetingRecipient | undefined> {
  if (doc.user_id) return (await userMap([String(doc.user_id)])).get(String(doc.user_id));
  const guest = guestOf(doc);
  return { name: guest.name, email: guest.email, destination: guestPhone(guest) };
}

/** The part of a meeting row that says who booked it. */
interface MeetingParty {
  user_id?: unknown;
  guest?: MeetingGuest | null;
}

/**
 * A row with no account is always a guest's — requestAsGuest is its only
 * writer — so a row with neither is broken data, and said so loudly rather
 * than notifying or linking nobody.
 */
function guestOf(doc: MeetingParty): MeetingGuest {
  if (!doc.guest) throw new GraphQLError('This meeting has neither an account nor a website guest behind it', { extensions: { code: 'INTERNAL_SERVER_ERROR' } });
  return doc.guest;
}

/** Batch-resolve category names for the super/category/sub ids on the docs. */
async function categoryNameMap(docs: any[]): Promise<Map<string, string>> {
  const ids = new Set<string>();
  for (const d of docs) {
    for (const k of ['super_category_id', 'category_id', 'sub_category_id'] as const) {
      if (d[k]) ids.add(String(d[k]));
    }
  }
  if (ids.size === 0) return new Map();
  const cats = await CategoryModel.find({ _id: { $in: [...ids] } }).select('name').lean();
  return new Map(cats.map((c: any) => [String(c._id), c.name as string]));
}

/** Best-effort in-app (Notification Center) message to a single user. The
 * optional link_url deep-links the notification tap to the meeting surface.
 * A website guest has no account, so no Notification Center to write to. */
async function notifyUserInApp(userId: unknown, title: string, body: string, link_url?: string | null) {
  if (!userId) return;
  try {
    const { notificationService } = await import('@modules/engagement/notification/notification.service');
    await notificationService.create({ title, body, scope: 'USER', target_user_ids: [userId], silent: false, link_url: link_url ?? null });
  } catch (err) {
    logs.server.error('meeting', 'notifyUserInApp', { error: err, msg: 'in-app notification failed', userId });
  }
}

/** Active onboarding staff who should be CC'd when a meeting is scheduled. */
async function onboardingAdminEmails(): Promise<string[]> {
  const admins = await UserModel.find({
    'metadata.role_keys': { $in: ['SUPER_ADMIN', 'ONBOARDING_MANAGER'] },
    'metadata.status': 'ACTIVE',
    'auth.email': { $ne: null },
  })
    .select('auth.email')
    .lean();
  return admins.map((u: any) => u.auth?.email).filter(Boolean);
}

/** Fixed-offset timezone label, e.g. "GMT+5:30" (IST) — meetings use one
 * configured offset, so we render the wall-clock time at that offset. */
function gmtLabel(offsetMin: number): string {
  const sign = offsetMin < 0 ? '-' : '+';
  const abs = Math.abs(offsetMin);
  return `GMT${sign}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
}

/** Human slot label in the configured onboarding timezone (not UTC) so the
 * applicant always sees the meeting time + zone they'll actually attend. */
function slotLabelTz(value: string | null | undefined, offsetMin: number): string {
  if (!value) return 'To be confirmed';
  const shifted = new Date(new Date(value).getTime() + offsetMin * 60_000);
  const formatted = shifted.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short', timeZone: 'UTC' });
  return `${formatted} ${gmtLabel(offsetMin)}`;
}

/**
 * The same instant as {@link slotLabelTz}, split in two: every onboarding
 * WhatsApp template prints "Date: {{2}}" and "Time: {{3}}" as separate
 * placeholders, so the combined label cannot fill them. A missing instant comes
 * back blank — the funnel refuses a blank value, which beats billing for a
 * message reading "Invalid Date".
 */
export function slotPartsTz(value: string | null | undefined, offsetMin: number): { date: string; time: string } {
  if (!value) return { date: '', time: '' };
  const shifted = new Date(new Date(value).getTime() + offsetMin * 60_000);
  return {
    date: shifted.toLocaleString('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }),
    time: shifted.toLocaleString('en-IN', { timeStyle: 'short', timeZone: 'UTC' }),
  };
}

const MEETING_KIND_LABELS: Record<string, string> = {
  VENUE: 'Venue',
  HOST: 'Host',
  ECOMM: 'E-Commerce Brand',
  CLUB_ADMIN: 'Club Admin',
  FREELANCER: 'Freelancer',
};

/** A kind's display name; Host is the fallback every notification already uses. */
export const meetingKindLabel = (kind: string): string => MEETING_KIND_LABELS[kind] ?? 'Host';

/**
 * Tell the integration layer (callback hooks, OpenWA, Integration Logs) what
 * just happened. Loaded lazily: that layer reads this file's helpers, and a
 * static import both ways would be a cycle. Never throws.
 */
async function emitEvent(event: OnboardingEvent, doc: MeetingLike, opts: { reason?: string | null; source?: OnboardingSource | null } = {}) {
  try {
    const { emitMeetingEvent } = await import('./integration/onboardingEvents');
    await emitMeetingEvent(event, doc, opts);
  } catch (err) {
    logs.server.error('meeting', 'emitEvent', { error: err, event });
  }
}

/** A new request: the application exists and its slot is booked — two events, in that order. */
async function emitBooked(doc: MeetingLike) {
  await emitEvent('onboarding.application.created', doc);
  await emitEvent('onboarding.meeting.booked', doc);
}

/** Whether OpenWA now carries this event, so the AiSensy leg must stay quiet. A lookup failure keeps AiSensy on. */
async function aisensyOff(event: OnboardingEvent): Promise<boolean> {
  try {
    return await openWaCarries(event);
  } catch (err) {
    logs.server.warn('meeting', 'aisensyOff', { error: err, event });
    return false;
  }
}

interface MeetingWaEvents {
  booked: string;
  interview: string;
  rejected: string;
}

/**
 * The WhatsApp scenarios each partner kind owns HERE. Keyed by the meeting's
 * own `kind` so a fifth partner type is one row here, not four more branches.
 *
 * `<PARTY>_ONBOARDING_APPROVED` is deliberately absent: a cleared interview
 * only DRAFTS the host/venue/brand/club-admin record (see `draftFromMeeting`),
 * and the applicant is not onboarded until staff approve that record under
 * Review on the Onboarded page. Telling them "approved 🎉" here said it a
 * review too early, and said it a second time when Review approved. The
 * approval message now belongs to each entity service's `approve()`.
 */
const MEETING_WA_EVENTS: Record<string, MeetingWaEvents> = {
  HOST: {
    booked: 'HOST_ONBOARDING_BOOKED',
    interview: 'HOST_ONBOARDING_INTERVIEW',
    // Its campaign `host_onboarding_rejection` was never created at AiSensy.
    // Once the template is approved under that name, the first send AiSensy
    // refuses creates it (`provisionCampaign` in whatsapp.service); until then
    // the funnel logs the outcome against that name for the console to surface.
    rejected: 'HOST_ONBOARDING_REJECTED',
  },
  VENUE: {
    booked: 'VENUE_ONBOARDING_BOOKED',
    interview: 'VENUE_ONBOARDING_INTERVIEW',
    rejected: 'VENUE_ONBOARDING_REJECTED',
  },
  ECOMM: {
    booked: 'ECOMM_ONBOARDING_BOOKED',
    interview: 'ECOMM_ONBOARDING_INTERVIEW',
    rejected: 'ECOMM_ONBOARDING_REJECTED',
  },
  // Its three campaigns are registered in @duncit/communication; until the
  // templates are approved at AiSensy the funnel logs each send against its
  // name, exactly as `host_onboarding_rejection` above did.
  FREELANCER: {
    booked: 'FREELANCER_ONBOARDING_BOOKED',
    interview: 'FREELANCER_ONBOARDING_INTERVIEW',
    rejected: 'FREELANCER_ONBOARDING_REJECTED',
  },
  CLUB_ADMIN: {
    booked: 'CLUB_ADMIN_ONBOARDING_BOOKED',
    interview: 'CLUB_ADMIN_ONBOARDING_INTERVIEW',
    rejected: 'CLUB_ADMIN_ONBOARDING_REJECTED',
  },
};

/** Host is the fallback kind, the same default MEETING_KIND_LABELS carries. */
const waEventsFor = (kind: string): MeetingWaEvents => MEETING_WA_EVENTS[kind] ?? MEETING_WA_EVENTS.HOST;

type MeetingEvent = 'scheduled' | 'rescheduled' | 'updated' | 'cleared' | 'rejected';

const MEETING_EVENT_INAPP: Record<MeetingEvent, (kind: string, slot: string) => { title: string; body: string }> = {
  scheduled: (kind, slot) => ({ title: 'Onboarding meeting scheduled', body: `Your ${kind} onboarding meeting is scheduled for ${slot}.` }),
  rescheduled: (kind, slot) => ({ title: 'Onboarding meeting rescheduled', body: `Your ${kind} onboarding meeting was moved to ${slot}.` }),
  updated: (kind) => ({ title: 'Onboarding meeting updated', body: `The details of your ${kind} onboarding meeting were updated.` }),
  // Not "approved": the interview is cleared and the record is drafted, and the
  // approval itself is the Review step on the Onboarded page.
  cleared: (kind) => ({ title: 'Onboarding interview cleared', body: `Your ${kind} interview went well — our team is reviewing your application now.` }),
  rejected: (kind) => ({ title: 'Onboarding update', body: `There's an update on your ${kind} onboarding request.` }),
};

/** A FREELANCER interview drafts nothing (see `draftFromMeeting`), so clearing
 * it is the end of the road — there is no Review step to wait for. */
const FREELANCER_CLEARED = {
  title: 'Onboarding interview cleared',
  body: 'Your Freelancer interview went well — set up your freelancer profile from Earn in the Duncit app.',
};

const inAppFor = (event: MeetingEvent, kind: string, kindLabel: string, slot: string) =>
  event === 'cleared' && kind === 'FREELANCER' ? FREELANCER_CLEARED : MEETING_EVENT_INAPP[event](kindLabel, slot);

/**
 * Single source for staff-driven meeting events: fires the in-app Notification
 * Center message (with a deep-link to the Earn surface) AND the matching email.
 * Best-effort per channel — callers wrap in try/catch so a delivery failure
 * never blocks the state change. Content is kept consistent across channels.
 */
async function notifyMeetingEvent(doc: any, event: MeetingEvent) {
  const kindLabel = MEETING_KIND_LABELS[doc.kind] ?? 'Host';
  const [who, av] = await Promise.all([applicantOf(doc), MeetingAvailabilityModel.findOne()]);
  const offset = av?.timezone_offset_minutes ?? 330;
  const slot = slotLabelTz(iso(doc.scheduled_at ?? doc.requested_at), offset);
  const link = doc.meeting_link || '';
  const notes = doc.notes || '';

  const inApp = inAppFor(event, doc.kind, kindLabel, slot);
  await notifyUserInApp(doc.user_id, inApp.title, inApp.body, MEETING_DEEP_LINK);

  // The applicant's address, missing or not. Guarding on it used to skip the
  // whole block, which cost two things: the send never recorded why nobody was
  // emailed, and the ADMIN notice below — which needs no applicant address at
  // all — was suppressed along with it.
  const to = who?.email ?? '';
  const name = who?.name ?? 'there';

  // Every scenario below is about this one meeting, so the funnel's
  // (event, entity, number) index is what stops a repeated staff save re-sending.
  //
  // `notifyEvent` sends the WhatsApp message AND its email off ONE array of
  // values. Three of these used to be a `sendMeeting*Email` call beside a
  // `sendWa` call, each naming the same meeting in its own words — and the
  // email half was the SAME template for all four partner kinds with the kind
  // as a variable, while WhatsApp already kept sixteen campaigns. The email now
  // matches: `host-onboarding-approved`, `venue-onboarding-approved` and so on,
  // so the venue team can rewrite the venue rejection without touching the
  // brand one. The generic `meeting-approved`/`meeting-rejected`/
  // `meeting-scheduled`/`meeting-booked` templates are what they replaced.
  const waEvents = waEventsFor(doc.kind);
  // When OpenWA carries the event, its AiSensy leg stays quiet: one WhatsApp message, not two.
  const notify = async (waEvent: string, params: readonly string[], vars: Record<string, string> | undefined, carried: OnboardingEvent) =>
    notifyEvent({
      event: waEvent,
      entityId: String(doc._id),
      user: who?.user,
      destination: who?.destination,
      name,
      params,
      email: to,
      vars,
      skip: { whatsapp: await aisensyOff(carried) },
    });

  if (event === 'scheduled') {
    const adminTo = await onboardingAdminEmails();
    if (adminTo.length > 0) {
      await sendMeetingScheduledAdminEmail({ to: adminTo.join(','), name, email: to, kind: kindLabel, slot, link, notes });
    }
    const when = slotPartsTz(iso(doc.scheduled_at ?? doc.requested_at), offset);
    await notify(waEvents.interview, [name, when.date, when.time, link], { notes }, 'onboarding.meeting.scheduled');
  } else if (event === 'rescheduled') {
    // A move reads as its own thing per party, exactly as booked/confirmed/
    // approved/rejected already do — `host-meeting-rescheduled` and its three
    // siblings. An EDIT to the link or the note is not a move and keeps the
    // shared template, which is the only case it still carries.
    const when = slotPartsTz(iso(doc.scheduled_at ?? doc.requested_at), offset);
    await sendMeetingRescheduledEmail({
      to,
      name,
      audience: doc.kind,
      kind: kindLabel,
      date: when.date,
      time: when.time,
      meeting_url: link,
      notes,
    });
  } else if (event === 'updated') {
    await sendMeetingUpdatedEmail({ to, name, kind: kindLabel, slot, link, notes });
  } else if (event === 'rejected') {
    await notify(waEvents.rejected, [name, doc.feedback ?? ''], undefined, 'onboarding.application.rejected');
  }
  // `cleared` is in-app only, sent above: the applicant is told their interview
  // went well, and the "you are approved" message waits for Review.
}

export interface MeetingFilter {
  kind?: SurveyKind | null;
  status?: MeetingStatus | null;
  from?: string | null;
  to?: string | null;
}

/** Allowlists for the shared table engine (onboardingMeetingsTable — DUNCIT TABLE CONTRACT v1). */
const MEETING_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['request_no', 'contact_name', 'contact_phone'],
  sortFields: {
    request_no: 'request_no',
    kind: 'kind',
    status: 'status',
    approval_status: 'approval_status',
    requested_at: 'requested_at',
    scheduled_at: 'scheduled_at',
    link: 'meeting_link',
    created_at: 'created_at',
  },
  filterFields: {
    request_no: { type: 'string' },
    link: { path: 'meeting_link', type: 'string' },
    kind: { type: 'enum' },
    status: { type: 'enum' },
    approval_status: { type: 'enum' },
    // Splits the "Cancelled" (self-cancel) vs "Rejected" (staff) status toggle.
    cancelled_by_staff: { type: 'boolean' },
    dismissed: { type: 'boolean' },
    requested_at: { type: 'date' },
    scheduled_at: { type: 'date' },
  },
  // Mirrors list(): order by the effective date (scheduled, then requested).
  defaultSort: { scheduled_at: 1, requested_at: 1 },
};

const notFound = () => new GraphQLError('Meeting not found', { extensions: { code: 'NOT_FOUND' } });

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const pad2 = (n: number) => String(n).padStart(2, '0');

/** Availability input guards — a bad value is a BAD_USER_INPUT error. */
function assertHhmm(value: string, label: string) {
  if (!TIME_RE.test(value)) {
    throw new GraphQLError(`${label} must be HH:mm`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
}

function assertRange(value: number, min: number, max: number, message: string) {
  if (value < min || value > max) {
    throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
  }
}

/** Wall-clock (offset-shifted) calendar day 'YYYY-MM-DD' for an instant. */
function localDayKey(instantMs: number, offsetMin: number): string {
  const local = new Date(instantMs + offsetMin * 60_000);
  return `${local.getUTCFullYear()}-${pad2(local.getUTCMonth() + 1)}-${pad2(local.getUTCDate())}`;
}

/** Holiday day keys ('YYYY-MM-DD') — onboarding-team leave that blocks slots. */
async function holidayDaySet(): Promise<Set<string>> {
  const docs = await MeetingHolidayModel.find().select('date').lean();
  return new Set(docs.map((d: any) => d.date as string));
}

/** True when the requested instant falls on a configured holiday. */
async function isHolidayInstant(requestedAt: string): Promise<boolean> {
  const [av, holidays] = await Promise.all([MeetingAvailabilityModel.findOne(), holidayDaySet()]);
  const offset = av?.timezone_offset_minutes ?? 330;
  return holidays.has(localDayKey(new Date(requestedAt).getTime(), offset));
}

const pubHoliday = (doc: any) => ({
  id: String(doc._id),
  date: doc.date,
  name: doc.name ?? '',
  type: doc.type ?? 'PUBLIC_HOLIDAY',
});

const HOLIDAY_BLOCKED = 'Our onboarding team is on leave that day — please pick another slot';

const pubAvailability = (doc: MeetingAvailabilityDoc) => ({
  id: String(doc._id),
  week_days: doc.week_days ?? [],
  start_time: doc.start_time,
  end_time: doc.end_time,
  slot_minutes: doc.slot_minutes,
  horizon_days: doc.horizon_days,
  timezone_offset_minutes: doc.timezone_offset_minutes,
  reminder_lead_hours: doc.reminder_lead_hours ?? DEFAULT_MEETING_REMINDER_LEAD_HOURS,
});

/** Hours before a scheduled meeting its applicant is reminded, until the
 * Onboarding portal saves its own value. */
export const DEFAULT_MEETING_REMINDER_LEAD_HOURS = 2;

/**
 * Expand the availability config into concrete future slots. All math is done
 * at the configured fixed UTC offset (wall-clock IST by default): we shift
 * "now" into local time, walk each local day in the horizon, and emit slots
 * between start and end on enabled weekdays. Pure — unit tested.
 */
export function generateSlots(
  av: Pick<MeetingAvailabilityDoc, 'week_days' | 'start_time' | 'end_time' | 'slot_minutes' | 'horizon_days' | 'timezone_offset_minutes'>,
  now: Date = new Date(),
  holidays: Set<string> = new Set(),
): { start_at: Date; end_at: Date }[] {
  const offsetMs = (av.timezone_offset_minutes ?? 330) * 60_000;
  const slotMs = Math.max(av.slot_minutes ?? 30, 5) * 60_000;
  const startMin = minutesOf(av.start_time ?? '10:00');
  const endMin = minutesOf(av.end_time ?? '19:00');
  const days = new Set(av.week_days ?? []);
  const localNow = new Date(now.getTime() + offsetMs);
  const slots: { start_at: Date; end_at: Date }[] = [];
  for (let i = 0; i < (av.horizon_days ?? 7); i++) {
    const local = new Date(localNow.getTime() + i * 86_400_000);
    if (!days.has(local.getUTCDay())) continue;
    // Skip onboarding-team holidays / leave days.
    if (holidays.has(`${local.getUTCFullYear()}-${pad2(local.getUTCMonth() + 1)}-${pad2(local.getUTCDate())}`)) continue;
    // UTC instant of this local day's midnight.
    const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - offsetMs;
    for (let m = startMin; m + av.slot_minutes <= endMin; m += av.slot_minutes) {
      const start = midnight + m * 60_000;
      if (start <= now.getTime()) continue;
      slots.push({ start_at: new Date(start), end_at: new Date(start + slotMs) });
    }
  }
  return slots;
}

interface OccupyOpts {
  /** Skip a user's own meetings (gate: keep your held slot selectable). */
  excludeUserId?: string | null;
  /** Skip one specific meeting (staff scheduling: keep its own slot selectable). */
  excludeMeetingId?: string | null;
}

/** Effective busy instants of other non-cancelled meetings — scheduled time wins. */
async function occupiedInstants(opts: OccupyOpts = {}): Promise<number[]> {
  const q: any = { status: { $in: ['REQUESTED', 'SCHEDULED'] } };
  if (opts.excludeUserId) q.user_id = { $ne: new Types.ObjectId(opts.excludeUserId) };
  if (opts.excludeMeetingId) q._id = { $ne: new Types.ObjectId(opts.excludeMeetingId) };
  const docs = await MeetingModel.find(q).select('requested_at scheduled_at').lean();
  return docs
    .map((d: any) => (d.scheduled_at ?? d.requested_at)?.getTime?.())
    .filter((t: any): t is number => typeof t === 'number');
}

/** A candidate instant collides with a busy one when their slot windows overlap
 * (covers staff-scheduled times that fall off the regular slot grid). */
const isTaken = (instant: number, busy: number[], slotMs: number) =>
  busy.some((t) => Math.abs(t - instant) < slotMs);

/** Slot length (ms) from the availability singleton — drives overlap windows. */
async function slotWindowMs(): Promise<number> {
  const av = await MeetingAvailabilityModel.findOne();
  return Math.max(av?.slot_minutes ?? 30, 5) * 60_000;
}

/**
 * Notify the applicant after staff schedule / reschedule / update a confirmed
 * meeting — the distinct events drive distinct copy. Best-effort: a delivery
 * failure must not fail the staff's update.
 */
async function notifyScheduleChange(doc: any, wasScheduled: boolean, prevScheduledMs: number | null) {
  const newScheduledMs = doc.scheduled_at?.getTime() ?? null;
  let event: MeetingEvent;
  if (!wasScheduled) {
    event = 'scheduled';
  } else if (newScheduledMs === prevScheduledMs) {
    event = 'updated';
  } else {
    event = 'rescheduled';
  }
  try {
    await notifyMeetingEvent(doc, event);
  } catch (err) {
    logs.server.error('meeting.update', 'notifyScheduleChange', { error: err, msg: 'notify failed', meetingId: String(doc?._id) });
  }
  // A link or note edit is not a new date: callbacks and OpenWA hear only real schedule changes.
  if (event === 'scheduled') await emitEvent('onboarding.meeting.scheduled', doc);
  else if (event === 'rescheduled') await emitEvent('onboarding.meeting.rescheduled', doc);
}

/** Best-effort applicant notification for booking, reschedule and cancellation. */
async function notifyApplicant(doc: any, event: 'booked' | 'rescheduled' | 'cancelled', reason?: string) {
  try {
    const [who, av] = await Promise.all([applicantOf(doc), MeetingAvailabilityModel.findOne()]);
    const offset = av?.timezone_offset_minutes ?? 330;
    const at = iso(doc.scheduled_at ?? doc.requested_at);
    // Sent regardless — an applicant with no address becomes a FAILED log row
    // instead of a booking nobody was told about.
    const opts = {
      to: who?.email ?? '',
      name: who?.name ?? 'there',
      kind: MEETING_KIND_LABELS[doc.kind] ?? 'Host',
      slot: slotLabelTz(at, offset),
      notes: doc.notes || '',
    };
    if (event === 'cancelled') {
      await sendMeetingCancelledEmail({ ...opts, reason: reason ?? '' });
      return;
    }
    const when = slotPartsTz(at, offset);
    // A reschedule supersedes the row and books a fresh one, so the new
    // meeting id is a new entity and its confirmation is not a duplicate.
    //
    // WhatsApp has no reschedule campaign, so the new slot still goes out as
    // the BOOKED message there. Its EMAIL leg is suppressed for a move and the
    // per-party rescheduled template sent below instead: an applicant pushing
    // their interview back was being told, in writing, that it had just been
    // booked.
    await notifyEvent({
      event: waEventsFor(doc.kind).booked,
      entityId: String(doc._id),
      user: who?.user,
      destination: who?.destination,
      name: opts.name,
      params: [opts.name, when.date, when.time],
      email: event === 'booked' ? opts.to : '',
      vars: { notes: opts.notes },
      skip: { whatsapp: await aisensyOff(event === 'booked' ? 'onboarding.meeting.booked' : 'onboarding.meeting.rescheduled') },
    });
    if (event === 'rescheduled') {
      await sendMeetingRescheduledEmail({
        to: opts.to,
        name: opts.name,
        audience: doc.kind,
        kind: opts.kind,
        date: when.date,
        time: when.time,
        meeting_url: doc.meeting_link || '',
        notes: opts.notes,
      });
    }
  } catch (err) {
    logs.server.error('meeting', 'notifyApplicant', { error: err, msg: 'applicant email failed', kind: event });
  }
}

/**
 * The rejection WhatsApp message for a staff REJECT.
 *
 * To the applicant, a staff Reject on the schedule and a Deny after the
 * interview are the same news — the application did not go through — so both
 * carry the party's rejection campaign (`venue_rejected_onboarding` and its
 * three siblings). Only Deny was sending it, so a rejected applicant heard
 * nothing on the channel they actually read.
 *
 * WhatsApp ONLY: the reject already sends its own cancellation email, which
 * says the thing the rejection template cannot — fill the survey again and book
 * a new slot. Letting `notifyEvent` send its email leg too would put two
 * different accounts of the same decision in one inbox.
 */
async function notifyRejectedByStaff(doc: any, reason: string) {
  try {
    const who = await applicantOf(doc);
    const name = who?.name ?? 'there';
    await notifyEvent({
      event: waEventsFor(doc.kind).rejected,
      entityId: String(doc._id),
      user: who?.user,
      destination: who?.destination,
      name,
      params: [name, reason],
      email: '',
      skip: { whatsapp: await aisensyOff('onboarding.application.rejected') },
    });
  } catch (err) {
    logs.server.error('meeting', 'notifyRejectedByStaff', {
      error: err,
      msg: 'rejection whatsapp failed',
      meetingId: String(doc?._id),
    });
  }
}

/** The staff-editable fields of a meeting (Onboarding portal update form). */
interface MeetingStaffInput {
  status?: MeetingStatus | null;
  scheduled_at?: string | null;
  meeting_link?: string | null;
  notes?: string | null;
}

/** Staff can't schedule onto a slot another applicant already holds. */
async function assertStaffSlotFree(meetingId: string, scheduledAt: string) {
  const [busy, slotMs] = await Promise.all([occupiedInstants({ excludeMeetingId: meetingId }), slotWindowMs()]);
  if (isTaken(new Date(scheduledAt).getTime(), busy, slotMs)) {
    throw new GraphQLError('That slot is already taken by another meeting', { extensions: { code: 'CONFLICT' } });
  }
}

/** Anything schedule-related in the staff edit — drives the applicant notify. */
const touchesSchedule = (input: MeetingStaffInput) =>
  input.scheduled_at !== undefined || input.meeting_link !== undefined || input.status != null;

/** Write the staff-editable fields onto the doc (caller saves). */
function applyStaffFields(doc: any, input: MeetingStaffInput, by?: string | null) {
  if (input.status != null) doc.status = input.status;
  if (input.scheduled_at !== undefined) doc.scheduled_at = input.scheduled_at ? new Date(input.scheduled_at) : null;
  if (input.meeting_link !== undefined) doc.meeting_link = input.meeting_link || null;
  if (input.notes !== undefined) doc.notes = input.notes;
  doc.created_by = doc.created_by ?? by ?? null;
}

/** On approval of an onboarding meeting, draft the matching onboarded entity so
 * it surfaces in the portal's Onboarded {Hosts,Venues,Brands} list — or, for
 * Club Admin, grant the CLUB_ADMIN role (no drafted entity). The Super →
 * Category → Sub the applicant chose in the gate (kept on the meeting) rides
 * into the drafted entity so its Edit dialog prefills it. Best-effort per kind. */
async function draftFromMeeting(doc: any, who?: { name: string; email: string }) {
  const userId = String(doc.user_id);
  const hasCategory = doc.super_category_id && doc.category_id && doc.sub_category_id;
  const category = hasCategory
    ? {
        super_category_id: String(doc.super_category_id),
        category_id: String(doc.category_id),
        sub_category_id: String(doc.sub_category_id),
      }
    : null;
  const prefill = {
    userId,
    name: who?.name ?? doc.contact_name ?? '',
    email: who?.email ?? '',
    phone: doc.contact_phone ?? '',
    category,
    // The seeded host category records which meeting granted it — the same
    // linkage the HOSTREQ flow keeps in host_categories.request_no.
    request_no: doc.request_no ?? null,
  };
  if (doc.kind === 'HOST') {
    const { hostService } = await import('@modules/venues/host/host.service');
    await hostService.createDraftFromApproval(prefill);
  } else if (doc.kind === 'VENUE') {
    const { venueService } = await import('@modules/venues/venue/venue.service');
    await venueService.createDraftFromApproval(prefill);
  } else if (doc.kind === 'ECOMM') {
    const { ecommBrandService } = await import('@modules/venues/ecommBrand/ecommBrand.service');
    await ecommBrandService.createDraftFromApproval(prefill);
    // Approval also grants the e-commerce role right away (mirrors CLUB_ADMIN)
    // so the applicant can open the ECOMM studio and finish their brand —
    // product listing itself stays gated on the brand's own approval.
    await ecommBrandService.grantEcommRole(userId);
  } else if (doc.kind === 'CLUB_ADMIN') {
    // Approval grants the CLUB_ADMIN role so the user gets the club-admin
    // dashboard in the Partners portal...
    const { userService } = await import('@modules/access/user/user.service');
    await userService.addRole(userId, 'CLUB_ADMIN');
    // ...and drafts the onboarding record the portal's table lists. It lands
    // DRAFT, so the table reads Inactive until the Onboarding Admin reviews
    // them — this kind used to be the one with no record at all.
    const { clubAdminProfileService } = await import(
      '@modules/clubs/clubAdminProfile/clubAdminProfile.service'
    );
    await clubAdminProfileService.createDraftFromApproval(prefill);
  }
}

/**
 * Attach a website guest's row to the account behind its proved email.
 *
 * The email is the identity a guest proved with a code, so the account that
 * holds it is theirs. With no such account yet there is nobody to draft a
 * record for or grant a role to, and staff are told exactly what to ask for.
 */
async function linkGuestToAccount(doc: MeetingParty): Promise<void> {
  const { email } = guestOf(doc);
  const account = await UserModel.findOne({ 'auth.email': email }).select('_id').lean();
  if (!account) {
    throw new GraphQLError(
      `This applicant booked from the website without a Duncit account. Ask them to sign up with ${email}, then approve.`,
      { extensions: { code: 'BAD_USER_INPUT' } }
    );
  }
  doc.user_id = account._id;
}

/** What the gate (app or website) sends to raise a request. */
export interface MeetingRequestInput {
  requested_at: string;
  notes?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  super_category_id?: string | null;
  category_id?: string | null;
  sub_category_id?: string | null;
}

/** A website guest: the proved email, and the name and number they typed. */
export interface MeetingGuest {
  name: string;
  email: string;
  phone_extension: string;
  phone_number: string;
}

/** One survey answer a guest gave, with the question as it read when they answered. */
export interface GuestSurveyAnswer {
  qid: string;
  label: string;
  answer: string;
}

/** The survey a guest answered, and their answers to it. */
export interface GuestSurvey {
  survey_id: string;
  answers: GuestSurveyAnswer[];
}

/** Whose history decides a re-application: an account's, or a guest's by email. */
export type MeetingApplicant = { userId: string } | { guestEmail: string };

/** Why a new request is refused: a live request, an undecided onboarding, or a finished one. */
export type ReapplyBlock = 'ACTIVE_REQUEST' | 'IN_PROCESS' | 'ONBOARDED';

export const REAPPLY_BLOCK_MESSAGES: Record<ReapplyBlock, string> = {
  ACTIVE_REQUEST: 'You already have an active meeting request — reschedule or cancel it first.',
  IN_PROCESS: 'Onboarding in process.',
  ONBOARDED: 'You are already onboarded.',
};

/** The applicant's own rows for a kind. A guest's are the account-less rows on
 * that email; once approval links one to an account it counts as the account's. */
const latestRowFilter = (who: MeetingApplicant, kind: SurveyKind) =>
  'userId' in who
    ? { user_id: new Types.ObjectId(who.userId), kind }
    : { user_id: null, 'guest.email': who.guestEmail, kind };

/** The fields every new request row carries, whoever raised it. */
const requestFields = (kind: SurveyKind, input: MeetingRequestInput) => ({
  kind,
  requested_at: new Date(input.requested_at),
  notes: input.notes ?? null,
  contact_name: input.contact_name ?? null,
  contact_phone: input.contact_phone,
  super_category_id: oid(input.super_category_id),
  category_id: oid(input.category_id),
  sub_category_id: oid(input.sub_category_id),
  status: 'REQUESTED' as const,
});

export const meetingService = {
  /** Global slot-availability config (singleton; created with defaults on first read). */
  async availability() {
    const doc = (await MeetingAvailabilityModel.findOne()) ?? (await MeetingAvailabilityModel.create({}));
    return pubAvailability(doc);
  },

  async updateAvailability(input: {
    week_days?: number[] | null;
    start_time?: string | null;
    end_time?: string | null;
    slot_minutes?: number | null;
    horizon_days?: number | null;
    timezone_offset_minutes?: number | null;
    reminder_lead_hours?: number | null;
  }) {
    const doc = (await MeetingAvailabilityModel.findOne()) ?? (await MeetingAvailabilityModel.create({}));
    if (input.week_days != null) {
      const days = [...new Set(input.week_days)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
      if (days.length === 0) {
        throw new GraphQLError('Pick at least one working day', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      doc.week_days = days;
    }
    if (input.start_time != null) {
      assertHhmm(input.start_time, 'Start time');
      doc.start_time = input.start_time;
    }
    if (input.end_time != null) {
      assertHhmm(input.end_time, 'End time');
      doc.end_time = input.end_time;
    }
    if (minutesOf(doc.start_time) >= minutesOf(doc.end_time)) {
      throw new GraphQLError('End time must be after the start time', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    if (input.slot_minutes != null) {
      assertRange(input.slot_minutes, 10, 240, 'Slot length must be between 10 and 240 minutes');
      doc.slot_minutes = input.slot_minutes;
    }
    if (input.horizon_days != null) {
      assertRange(input.horizon_days, 1, 60, 'Booking horizon must be between 1 and 60 days');
      doc.horizon_days = input.horizon_days;
    }
    if (input.timezone_offset_minutes != null) doc.timezone_offset_minutes = input.timezone_offset_minutes;
    if (input.reminder_lead_hours != null) {
      assertRange(input.reminder_lead_hours, 0, 72, 'Reminder must be between 0 and 72 hours before');
      doc.reminder_lead_hours = input.reminder_lead_hours;
    }
    await doc.save();
    return pubAvailability(doc);
  },

  /** Onboarding-team holidays / leave days (sorted by date). */
  async holidays() {
    const docs = await MeetingHolidayModel.find().sort({ date: 1 });
    return docs.map(pubHoliday);
  },

  /** Add (or update) a holiday — one entry per calendar day. */
  async addHoliday(input: { date: string; name?: string | null; type?: HolidayType | null }) {
    if (!DATE_RE.test(input.date ?? '')) {
      throw new GraphQLError('Holiday date must be YYYY-MM-DD', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const doc = await MeetingHolidayModel.findOneAndUpdate(
      { date: input.date },
      { $set: { name: input.name ?? '', type: input.type ?? 'PUBLIC_HOLIDAY' } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
    return pubHoliday(doc);
  },

  async removeHoliday(id: string) {
    const r = await MeetingHolidayModel.deleteOne({ _id: new Types.ObjectId(id) });
    return r.deletedCount > 0;
  },

  /** Bookable slots — booked instants disabled.
   * - Staff scheduling a specific meeting pass `excludeMeetingId`: only OTHER
   *   meetings block it.
   * - The user gate/reschedule pass `kind`: block other users AND the caller's
   *   own OTHER-kind meetings (so a slot already booked in another onboarding
   *   flow shows unavailable), while keeping the caller's own same-kind slot
   *   selectable — matching request()/reschedule validation.
   * - A signed-out website visitor (no userId) holds nothing, so every active
   *   meeting blocks its slot. */
  async slots(userId: string | null, opts: { kind?: SurveyKind | null; excludeMeetingId?: string | null } = {}) {
    const doc = (await MeetingAvailabilityModel.findOne()) ?? (await MeetingAvailabilityModel.create({}));
    let occupy: OccupyOpts;
    if (!userId) {
      occupy = {};
    } else if (opts.excludeMeetingId) {
      occupy = { excludeMeetingId: opts.excludeMeetingId };
    } else if (opts.kind) {
      const own = await MeetingModel.findOne({ user_id: new Types.ObjectId(userId), kind: opts.kind, status: { $in: ['REQUESTED', 'SCHEDULED'] } })
        .select('_id')
        .sort({ created_at: -1 });
      occupy = own ? { excludeMeetingId: String(own._id) } : {};
    } else {
      occupy = { excludeUserId: userId };
    }
    const [busy, holidays] = await Promise.all([occupiedInstants(occupy), holidayDaySet()]);
    const slotMs = Math.max(doc.slot_minutes ?? 30, 5) * 60_000;
    return generateSlots(doc, new Date(), holidays).map((slot) => ({
      start_at: slot.start_at.toISOString(),
      end_at: slot.end_at.toISOString(),
      available: !isTaken(slot.start_at.getTime(), busy, slotMs),
    }));
  },

  /** Status of the caller's linked onboarded record for a kind (latest row), or
   * null for CLUB_ADMIN (no onboarded entity) / before any record exists. Backs
   * the OnboardingMeeting.onboarded_status field and the re-apply block. */
  async onboardedStatusFor(userId: string, kind: SurveyKind): Promise<string | null> {
    const uid = new Types.ObjectId(userId);
    if (kind === 'HOST') {
      const { HostModel } = await import('@modules/venues/host/host.model');
      const h = await HostModel.findOne({ user_id: uid }).select('status').sort({ created_at: -1 });
      return (h?.status as string) ?? null;
    }
    if (kind === 'VENUE') {
      const { VenueModel } = await import('@modules/venues/venue/venue.model');
      const v = await VenueModel.findOne({ owner_user_id: uid }).select('status').sort({ created_at: -1 });
      return (v?.status as string) ?? null;
    }
    if (kind === 'ECOMM') {
      const { EcommBrandModel } = await import('@modules/venues/ecommBrand/ecommBrand.model');
      const b = await EcommBrandModel.findOne({ owner_user_id: uid }).select('status').sort({ created_at: -1 });
      return (b?.status as string) ?? null;
    }
    return null;
  },

  /** Why the user may NOT raise a new request for this kind, given their LATEST
   * row — as a code, so the website can say it in the visitor's language beside
   * the field that tripped it. Null when re-application is allowed. */
  async reapplyBlock(latest: any, kind: SurveyKind): Promise<ReapplyBlock | null> {
    if (!latest) return null;
    if (latest.status === 'REQUESTED' || latest.status === 'SCHEDULED') return 'ACTIVE_REQUEST';
    if (latest.status !== 'DONE') return null; // CANCELLED → re-apply allowed
    if (latest.approval_status === 'NONE' || latest.approval_status === 'PENDING') return 'IN_PROCESS';
    if (latest.approval_status !== 'APPROVED') return null; // DENIED → re-apply allowed
    // Meeting approved: check the onboarded record — under review, live, or rejected.
    // Approval always links a guest row to an account, so user_id is set here.
    const onboarded = await meetingService.onboardedStatusFor(String(latest.user_id), kind);
    if (onboarded === 'DRAFT' || onboarded === 'SUBMITTED') return 'IN_PROCESS';
    if (onboarded === 'APPROVED') return 'ONBOARDED';
    // No drafted record behind these: the approval itself is the onboarding
    // (CLUB_ADMIN is granted its role; a FREELANCER's interview is cleared).
    if (kind === 'CLUB_ADMIN' || kind === 'FREELANCER') return 'ONBOARDED';
    return null; // REJECTED (or missing) → re-apply allowed
  },

  /** `reapplyBlock` as the sentence the booking doors refuse with. */
  async reapplyBlockReason(latest: any, kind: SurveyKind): Promise<string | null> {
    const block = await meetingService.reapplyBlock(latest, kind);
    return block ? REAPPLY_BLOCK_MESSAGES[block] : null;
  },

  /** The applicant's LATEST row for a kind — the one `reapplyBlock` reads. */
  latestRow(who: MeetingApplicant, kind: SurveyKind) {
    return MeetingModel.findOne(latestRowFilter(who, kind)).sort({ created_at: -1 });
  },

  /** The latest account-less row booked with this WhatsApp number, for the
   * website's live check: a guest who comes back with a new email but the same
   * number is still the same applicant. */
  latestGuestRowByPhone(phoneExtension: string, phoneNumber: string, kind: SurveyKind) {
    return MeetingModel.findOne({ user_id: null, 'guest.phone_number': phoneNumber, 'guest.phone_extension': phoneExtension, kind }).sort({
      created_at: -1,
    });
  },

  /**
   * Every check a NEW request must pass, writing nothing. `request` and
   * `requestAsGuest` run it first; the website runs it before it spends the
   * visitor's email proof, so a taken slot costs them a re-pick, not a new code.
   */
  async assertCanRequest(who: MeetingApplicant, kind: SurveyKind, requestedAt: string, contactPhone?: string | null) {
    if (!requestedAt) throw new GraphQLError('A preferred date & time is required', { extensions: { code: 'BAD_USER_INPUT' } });
    if (!contactPhone?.trim()) {
      throw new GraphQLError('Phone number is required so our onboarding team can reach you', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    // History model (Item 1): the applicant's LATEST row for this kind decides
    // whether a NEW request is allowed — never overwrite. An active request, an
    // undecided DONE meeting, or an onboarded record still under review all
    // block re-application (Item 2); a Cancelled/Denied/Rejected chain re-opens.
    const latest = await meetingService.latestRow(who, kind);
    const blocked = await meetingService.reapplyBlockReason(latest, kind);
    if (blocked) throw new GraphQLError(blocked, { extensions: { code: 'CONFLICT' } });
    // Slot race: block instants held by any other active meeting (this applicant
    // has no active meeting for THIS kind — that would have blocked above).
    const [busy, slotMs] = await Promise.all([occupiedInstants({}), slotWindowMs()]);
    if (isTaken(new Date(requestedAt).getTime(), busy, slotMs)) {
      throw new GraphQLError('That slot is already booked — please pick another one', { extensions: { code: 'CONFLICT' } });
    }
    if (await isHolidayInstant(requestedAt)) {
      throw new GraphQLError(HOLIDAY_BLOCKED, { extensions: { code: 'CONFLICT' } });
    }
  },

  /** User raises a NEW meeting request for a kind (a fresh history record). */
  async request(userId: string, kind: SurveyKind, input: MeetingRequestInput, opts: { source?: MeetingSource } = {}) {
    // The claim makes check-then-create atomic per slot, across every channel and instance.
    const doc = await withSlotLock(input.requested_at, async () => {
      await meetingService.assertCanRequest({ userId }, kind, input.requested_at, input.contact_phone);
      // Every submission is a brand-new immutable record with a fresh request id —
      // prior rows are kept forever for audit/history (never overwritten).
      return MeetingModel.create({
        ...requestFields(kind, input),
        request_no: await nextMeetingRequestNo(kind),
        user_id: new Types.ObjectId(userId),
        source: opts.source ?? 'APP',
      });
    });
    // Completing the gate (meeting requested) is what pushes the survey data
    // into CRM as a lead. Best-effort — a sync failure must not block the
    // user's meeting request.
    try {
      await leadSurveyService.syncFromGate(userId, kind);
    } catch (err) {
      logs.server.error('meeting.request', 'syncFromGate', { error: err, msg: 'syncFromGate failed', userId, kind });
    }
    await notifyApplicant(doc, 'booked');
    await emitBooked(doc);
    return pub(doc);
  },

  /**
   * A website visitor with no account books the interview. The email is the
   * one their code proved; the survey answers ride on the row (with each
   * question's label as it read), and the CRM lead is raised from both. The row
   * is linked to an account at approval — see `decide`.
   */
  async requestAsGuest(
    guest: MeetingGuest,
    kind: SurveyKind,
    input: MeetingRequestInput,
    survey: GuestSurvey | null,
    opts: { source?: MeetingSource } = {},
  ) {
    const doc = await withSlotLock(input.requested_at, async () => {
      await meetingService.assertCanRequest({ guestEmail: guest.email }, kind, input.requested_at, input.contact_phone);
      return MeetingModel.create({
        ...requestFields(kind, input),
        request_no: await nextMeetingRequestNo(kind),
        user_id: null,
        source: opts.source ?? 'WEBSITE',
        guest,
        guest_survey_answers: survey?.answers ?? [],
      });
    });
    try {
      await leadSurveyService.syncFromGuest(guest, kind, input, survey);
    } catch (error) {
      logs.server.error('meeting.requestAsGuest', 'syncFromGuest', { error, msg: 'syncFromGuest failed', kind });
    }
    await notifyApplicant(doc, 'booked');
    await emitBooked(doc);
    return pub(doc);
  },

  /** User moves their meeting to a new open slot. Per the history model this
   * SUPERSEDES the current active row (kept as a Cancelled audit entry) and
   * raises a fresh REQUESTED record — contact details + taxonomy carry over. */
  async rescheduleMyMeeting(userId: string, kind: SurveyKind, requestedAt: string, reason?: string | null) {
    return meetingService.rescheduleFor({ userId }, kind, requestedAt, reason);
  },

  /** The applicant's own move — an account's, or a guest's proved by their email or WhatsApp number. */
  async rescheduleFor(who: MeetingApplicant, kind: SurveyKind, requestedAt: string, reason?: string | null) {
    if (!requestedAt) throw new GraphQLError('A new date & time is required', { extensions: { code: 'BAD_USER_INPUT' } });
    return withSlotLock(requestedAt, () => meetingService.moveActive(who, kind, requestedAt, reason));
  },

  /** The body of a reschedule, run while the new slot is claimed. */
  async moveActive(who: MeetingApplicant, kind: SurveyKind, requestedAt: string, reason?: string | null) {
    const doc = await MeetingModel.findOne({ ...latestRowFilter(who, kind), status: { $in: ['REQUESTED', 'SCHEDULED'] } }).sort({ created_at: -1 });
    if (!doc) throw notFound();
    // Block other users' slots and the user's own other-kind meetings (the row
    // being superseded is excluded so its current slot doesn't block itself).
    const [busy, slotMs] = await Promise.all([occupiedInstants({ excludeMeetingId: String(doc._id) }), slotWindowMs()]);
    // A reschedule must move to a DIFFERENT slot — the current one is shown for
    // reference only and cannot be re-picked.
    const currentMs = (doc.scheduled_at ?? doc.requested_at)?.getTime();
    if (currentMs != null && Math.abs(new Date(requestedAt).getTime() - currentMs) < slotMs) {
      throw new GraphQLError('Please choose a different time slot to reschedule', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    if (isTaken(new Date(requestedAt).getTime(), busy, slotMs)) {
      throw new GraphQLError('That slot is already booked — please pick another one', { extensions: { code: 'CONFLICT' } });
    }
    if (await isHolidayInstant(requestedAt)) {
      throw new GraphQLError(HOLIDAY_BLOCKED, { extensions: { code: 'CONFLICT' } });
    }
    const cleanReason = await assertValidMeetingReason(who, reason);
    // Supersede the current row (kept for audit), then raise a fresh request.
    doc.status = 'CANCELLED';
    doc.cancel_reason = 'Superseded by reschedule';
    doc.cancelled_by_staff = false;
    await doc.save();
    const fresh = await MeetingModel.create({
      request_no: await nextMeetingRequestNo(kind),
      kind,
      user_id: doc.user_id ?? null,
      // A guest's row stays a guest's, from the channel it came in on.
      source: doc.source ?? 'APP',
      guest: doc.guest ?? null,
      guest_survey_answers: doc.guest_survey_answers ?? [],
      requested_at: new Date(requestedAt),
      notes: doc.notes ?? null,
      contact_name: doc.contact_name ?? null,
      contact_phone: doc.contact_phone ?? null,
      super_category_id: doc.super_category_id ?? null,
      category_id: doc.category_id ?? null,
      sub_category_id: doc.sub_category_id ?? null,
      status: 'REQUESTED',
      reschedule_count: (doc.reschedule_count ?? 0) + 1,
      reschedule_reason: cleanReason,
    });
    await notifyApplicant(fresh, 'rescheduled');
    await emitEvent('onboarding.meeting.rescheduled', fresh, { reason: cleanReason });
    return pub(fresh);
  },

  /** User cancels their own active meeting — frees the slot and unlocks the Earn
   * card (kept as a 'Cancelled' history row, distinct from a staff 'Rejected'). */
  async cancelMyMeeting(userId: string, kind: SurveyKind, reason?: string | null) {
    return meetingService.cancelFor({ userId }, kind, reason);
  },

  /** The applicant's own cancel — an account's, or a guest's proved by their email or WhatsApp number. */
  async cancelFor(who: MeetingApplicant, kind: SurveyKind, reason?: string | null) {
    const doc = await MeetingModel.findOne({ ...latestRowFilter(who, kind), status: { $in: ['REQUESTED', 'SCHEDULED'] } }).sort({ created_at: -1 });
    if (!doc) throw notFound();
    const cleanReason = await assertValidMeetingReason(who, reason);
    doc.status = 'CANCELLED';
    doc.cancel_reason = cleanReason;
    doc.cancelled_by_staff = false;
    await doc.save();
    await notifyApplicant(doc, 'cancelled');
    await emitEvent('onboarding.meeting.cancelled', doc, { reason: cleanReason });
    return pub(doc);
  },

  /** Onboarding staff cancel a meeting with a reason (e.g. survey not
   * satisfying) — the applicant is emailed the reason, told on WhatsApp that
   * the application was rejected, and asked to fill the survey again and book a
   * new slot. */
  async cancelByStaff(id: string, reason: string) {
    if (!reason?.trim()) {
      throw new GraphQLError('A cancellation reason is required', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const doc = await MeetingModel.findById(id);
    if (!doc) throw notFound();
    const cleanReason = reason.trim();
    doc.status = 'CANCELLED';
    doc.cancel_reason = cleanReason;
    // Staff rejection — surfaced as "Rejected" (vs a user self-cancel "Cancelled").
    doc.cancelled_by_staff = true;
    await doc.save();
    await notifyApplicant(
      doc,
      'cancelled',
      `Reason: ${cleanReason}. Please fill the survey again and book a new slot from Earn with Duncit.`,
    );
    // The same campaign Deny sends, because it is the same outcome — a reject
    // that only emailed left the WhatsApp half of the decision unsent.
    await notifyRejectedByStaff(doc, cleanReason);
    await emitEvent('onboarding.meeting.cancelled', doc, { reason: cleanReason });
    await emitEvent('onboarding.application.rejected', doc, { reason: cleanReason });
    await notifyUserInApp(
      doc.user_id,
      'Onboarding meeting cancelled',
      `Your ${MEETING_KIND_LABELS[doc.kind] ?? 'onboarding'} meeting was cancelled. Reason: ${cleanReason}`,
      MEETING_DEEP_LINK,
    );
    return pubJoined(doc);
  },

  /** Onboarding staff hide a cancelled meeting from the calendar (Outlook
   * "remove from my calendar") — the record stays for audit. */
  async dismiss(id: string) {
    const doc = await MeetingModel.findById(id);
    if (!doc) throw notFound();
    if (doc.status !== 'CANCELLED') {
      throw new GraphQLError('Only cancelled meetings can be removed from the calendar', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    doc.dismissed = true;
    await doc.save();
    return pubJoined(doc);
  },

  /** Onboarding staff approve or deny a DONE meeting themselves — no admin
   * round-trip. Approval drafts the onboarded host/venue/seller (or grants the
   * club-admin role) and tells the applicant, in-app, that their interview is
   * cleared and under review; the "you are approved" email/WhatsApp belongs to
   * the Review step on the Onboarded page, not here. A denial still carries the
   * interviewer's feedback on every channel. Only a DONE meeting that has not
   * yet been decided can be decided; a DENIED meeting re-opens when the user
   * re-applies. */
  async decide(id: string, decision: 'APPROVED' | 'DENIED', feedback: string) {
    if (!feedback?.trim()) {
      throw new GraphQLError('Add your feedback before deciding', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const doc = await MeetingModel.findById(id);
    if (!doc) throw notFound();
    if (doc.status !== 'DONE') {
      throw new GraphQLError('Mark the meeting as done before approving it', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    if (doc.approval_status !== 'NONE') {
      throw new GraphQLError('This meeting has already been decided', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    // Approval drafts a record or grants a role ON AN ACCOUNT, so a website
    // guest's row is linked first — before anything is committed.
    if (decision === 'APPROVED' && !doc.user_id) await linkGuestToAccount(doc);
    doc.feedback = feedback.trim();
    doc.feedback_sent_at = new Date();
    doc.approval_status = decision;
    await doc.save();
    if (decision === 'APPROVED') {
      // Best-effort, exactly like the notify below: the decision is already
      // committed, so a drafting failure must NOT fail the mutation. It used to
      // throw straight through, which left the row decided in Mongo while the
      // portal saw a GraphQL error, skipped its refetch and kept showing the
      // "Approve / Deny" action — and every retry then hit the
      // "already been decided" guard, so the row never updated without a reload.
      try {
        const names = await userMap([String(doc.user_id)]);
        await draftFromMeeting(doc, names.get(String(doc.user_id)));
      } catch (err) {
        logs.server.error('meeting.decide', 'decide', {
          error: err,
          msg: 'drafting the onboarded entity failed',
          meetingId: id,
          kind: doc.kind,
        });
      }
    }
    try {
      await notifyMeetingEvent(doc, decision === 'APPROVED' ? 'cleared' : 'rejected');
    } catch (err) {
      logs.server.error('meeting.decide', 'decide', { error: err, msg: 'notify failed', meetingId: id, decision });
    }
    await emitEvent(decision === 'APPROVED' ? 'onboarding.application.approved' : 'onboarding.application.rejected', doc, {
      reason: decision === 'DENIED' ? doc.feedback : null,
    });
    return pubJoined(doc);
  },

  /** The user's LATEST request for a kind (history model → newest row wins). */
  async myMeeting(userId: string, kind: SurveyKind) {
    return pub(await MeetingModel.findOne({ user_id: new Types.ObjectId(userId), kind }).sort({ created_at: -1 }));
  },

  /** The user's LATEST meeting per kind — drives the Earn page cards. Older
   * history rows are excluded here (they surface only in the portal tables). */
  async myMeetings(userId: string) {
    const docs = await MeetingModel.find({ user_id: new Types.ObjectId(userId) }).sort({ created_at: -1 });
    const latestByKind = new Map<string, (typeof docs)[number]>();
    for (const d of docs) {
      if (!latestByKind.has(d.kind)) latestByKind.set(d.kind, d);
    }
    return [...latestByKind.values()].map((d) => pub(d));
  },

  /** Onboarding list — calendar uses (from,to); tables use kind. */
  async list(filter: MeetingFilter = {}) {
    const q: any = {};
    if (filter.kind) q.kind = filter.kind;
    if (filter.status) q.status = filter.status;
    if (filter.from || filter.to) {
      // Order by the effective date (scheduled when set, else requested).
      q.$or = [{ scheduled_at: range(filter) }, { scheduled_at: null, requested_at: range(filter) }];
    }
    const docs = await MeetingModel.find(q).sort({ scheduled_at: 1, requested_at: 1 });
    const [names, catNames] = await Promise.all([
      userMap(docs.map((d: any) => String(d.user_id))),
      categoryNameMap(docs),
    ]);
    return docs.map((d) => pub(d, names, catNames));
  },

  /** Server-side table page (search/filter/sort/paginate) for onboardingMeetingsTable. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery(
      MeetingModel,
      {},
      input,
      MEETING_TABLE_CONFIG
    );
    const [names, catNames] = await Promise.all([
      userMap(docs.map((d: any) => String(d.user_id))),
      categoryNameMap(docs),
    ]);
    return { rows: docs.map((d) => pub(d, names, catNames)), total, page, page_size };
  },

  /** Onboarding staff schedule/track a meeting (date, link, status, notes). */
  async update(id: string, input: MeetingStaffInput, by?: string | null) {
    const doc = await MeetingModel.findById(id);
    if (!doc) throw notFound();
    if (input.scheduled_at) {
      await assertStaffSlotFree(id, input.scheduled_at);
    }
    // Capture the prior schedule state so we can classify the event after save.
    const wasScheduled = doc.status === 'SCHEDULED';
    const wasDone = doc.status === 'DONE';
    const prevScheduledMs = doc.scheduled_at?.getTime() ?? null;
    const touchedSchedule = touchesSchedule(input);
    applyStaffFields(doc, input, by);
    await doc.save();
    if (doc.status === 'SCHEDULED' && touchedSchedule) {
      await notifyScheduleChange(doc, wasScheduled, prevScheduledMs);
    }
    if (doc.status === 'DONE' && !wasDone) await emitEvent('onboarding.meeting.completed', doc);
    return pubJoined(doc);
  },
};

function range(f: MeetingFilter) {
  const r: any = {};
  if (f.from) r.$gte = new Date(f.from);
  if (f.to) r.$lte = new Date(f.to);
  return r;
}
