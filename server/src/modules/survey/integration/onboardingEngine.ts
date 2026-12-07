import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { CategoryModel } from '@modules/pods/category/category.model';
import { MeetingModel } from '../meeting.model';
import { meetingKindLabel, meetingService, slotPartsTz, type MeetingApplicant } from '../meeting.service';
import { earnMeetingOtp } from '../earnMeeting.otp';
import { earnMeetingService } from '../earnMeeting.service';
import { surveyService } from '../survey.service';
import { SURVEY_KINDS, type SurveyKind } from '../survey.model';
import type { OnboardingSource } from './onboardingIntegration.constants';
import { OnboardingIntegrationModel } from './onboardingIntegration.model';
import { emitEmailVerification } from './onboardingEvents';

/**
 * The centralized onboarding engine. The website's GraphQL mutations, the
 * WhatsApp bot's onboarding steps, the partner REST API and MCP all call these
 * functions — which call the SAME meeting, survey and email-proof services the
 * website already used. Nothing here keeps its own copy of availability,
 * holidays, slot length or booking rules: every answer is read from the
 * Onboarding portal's settings at the moment it is asked.
 */

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const ACTIVE = ['REQUESTED', 'SCHEDULED'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PHONE_MATCH_DIGITS = 10;

/** Refuses when onboarding staff switched this channel off. A channel never configured counts as on. */
export async function assertChannelOn(key: string): Promise<void> {
  const row = await OnboardingIntegrationModel.findOne({ key }).select('enabled name').lean();
  if (row && !row.enabled) {
    throw new GraphQLError(`The ${row.name} integration is switched off in Onboarding settings`, { extensions: { code: 'FORBIDDEN' } });
  }
}

export const isSurveyKind = (value: unknown): value is SurveyKind => typeof value === 'string' && (SURVEY_KINDS as readonly string[]).includes(value);

function assertKind(value: unknown): SurveyKind {
  if (!isSurveyKind(value)) throw badInput(`Pick one of: ${SURVEY_KINDS.join(', ')}`);
  return value;
}

/** The timezone offset the Onboarding portal works in. */
async function offsetMinutes(): Promise<number> {
  const av = await meetingService.availability();
  return av.timezone_offset_minutes;
}

/** `YYYY-MM-DD` of an instant on the portal's wall clock. Pure. */
export function localDate(instant: string, offsetMin: number): string {
  return new Date(Date.parse(instant) + offsetMin * 60_000).toISOString().slice(0, 10);
}

export interface EngineDate {
  date: string;
  label: string;
  available_slots: number;
}

export interface EngineSlot {
  start_at: string;
  end_at: string;
  date: string;
  time: string;
}

export interface ApplicantStatus {
  meeting_id: string;
  request_no: string | null;
  kind: SurveyKind;
  kind_label: string;
  status: string;
  approval_status: string;
  source: string;
  slot_at: string | null;
  slot_date: string;
  slot_time: string;
  /** Only once staff confirmed the call. */
  meeting_link: string | null;
  cancel_reason: string | null;
  reschedule_count: number;
}

interface MeetingRow {
  _id: Types.ObjectId;
  request_no?: string | null;
  kind: SurveyKind;
  status: string;
  approval_status?: string | null;
  source?: string | null;
  requested_at?: Date | null;
  scheduled_at?: Date | null;
  meeting_link?: string | null;
  cancel_reason?: string | null;
  reschedule_count?: number | null;
  user_id?: Types.ObjectId | null;
  guest?: { email?: string | null } | null;
}

function statusView(row: MeetingRow, offset: number): ApplicantStatus {
  const at = row.scheduled_at ?? row.requested_at ?? null;
  const when = slotPartsTz(at ? at.toISOString() : null, offset);
  return {
    meeting_id: String(row._id),
    request_no: row.request_no ?? null,
    kind: row.kind,
    kind_label: meetingKindLabel(row.kind),
    status: row.status,
    approval_status: row.approval_status ?? 'NONE',
    source: row.source ?? 'APP',
    slot_at: at ? at.toISOString() : null,
    slot_date: when.date,
    slot_time: when.time,
    meeting_link: row.status === 'SCHEDULED' ? row.meeting_link || null : null,
    cancel_reason: row.cancel_reason ?? null,
    reschedule_count: row.reschedule_count ?? 0,
  };
}

/** Who owns a row, as the meeting service's reschedule and cancel rules read it. */
function applicantOf(row: MeetingRow): MeetingApplicant {
  if (row.user_id) return { userId: String(row.user_id) };
  if (row.guest?.email) return { guestEmail: row.guest.email };
  throw new GraphQLError('This meeting has no applicant on record', { extensions: { code: 'NOT_FOUND' } });
}

async function activeRowsFor(filter: Record<string, unknown>, kind?: SurveyKind | null): Promise<MeetingRow[]> {
  return MeetingModel.find({ ...filter, ...(kind ? { kind } : {}), status: { $in: ACTIVE } })
    .sort({ created_at: -1 })
    .limit(10)
    .lean<MeetingRow[]>();
}

/** The applicant's rows found by the WhatsApp number they booked with (the bot's verified sender). */
function phoneFilter(phone: string): Record<string, unknown> {
  const digits = phone.replaceAll(/\D/g, '');
  if (digits.length < PHONE_MATCH_DIGITS) throw badInput('A full WhatsApp number is needed');
  const tail = digits.slice(-PHONE_MATCH_DIGITS);
  // Digits only, so the pattern carries no user-controlled metacharacters.
  return { $or: [{ contact_phone: { $regex: `${tail}$` } }, { 'guest.phone_number': tail }] };
}

async function emailFilter(email: string): Promise<Record<string, unknown>> {
  const { UserModel } = await import('@modules/access/user/user.model');
  const account = await UserModel.findOne({ 'auth.email': email }).select('_id').lean();
  return account ? { $or: [{ user_id: account._id }, { user_id: null, 'guest.email': email }] } : { user_id: null, 'guest.email': email };
}

export const onboardingEngine = {
  /** The onboarding types every channel offers, with their display names. */
  kinds() {
    return SURVEY_KINDS.map((kind) => ({ kind, label: meetingKindLabel(kind) }));
  },

  /** One level of the Super → Category → Sub taxonomy, active only, in the portal's order. */
  async categories(parentId?: string | null) {
    if (parentId && !Types.ObjectId.isValid(parentId)) throw badInput('Unknown category');
    const filter = parentId ? { parent_id: new Types.ObjectId(parentId), is_active: true } : { level: 'SUPER', is_active: true };
    const rows = await CategoryModel.find(filter).select('name slug level parent_id sort_order').sort({ sort_order: 1, name: 1 }).lean();
    return rows.map((row) => ({ id: String(row._id), name: row.name, slug: row.slug, level: row.level, parent_id: row.parent_id ? String(row.parent_id) : null }));
  },

  /** The survey the applicant answers for their kind and taxonomy — the website's exact resolution. */
  async survey(kind: unknown, scope: { super_category_id?: string | null; category_id?: string | null; sub_category_id?: string | null } = {}) {
    return surveyService.activeFor({ kind: assertKind(kind), ...scope });
  },

  /** Working days, hours, slot length, horizon and holidays, as the Onboarding portal saved them. */
  async settings() {
    const [availability, holidays] = await Promise.all([meetingService.availability(), meetingService.holidays()]);
    return { availability, holidays };
  },

  /** Days with at least one free slot. Holidays, past and booked slots are already left out. */
  async dates(kind: unknown): Promise<EngineDate[]> {
    const checked = assertKind(kind);
    const [slots, offset] = await Promise.all([meetingService.slots(null, { kind: checked }), offsetMinutes()]);
    const byDate = new Map<string, EngineDate>();
    for (const slot of slots) {
      if (!slot.available) continue;
      const date = localDate(slot.start_at, offset);
      const row = byDate.get(date) ?? { date, label: slotPartsTz(slot.start_at, offset).date, available_slots: 0 };
      row.available_slots += 1;
      byDate.set(date, row);
    }
    return [...byDate.values()];
  },

  /** The free slots on one day. */
  async slots(kind: unknown, date: unknown): Promise<EngineSlot[]> {
    const checked = assertKind(kind);
    if (typeof date !== 'string' || !DATE_RE.test(date)) throw badInput('Pick a date as YYYY-MM-DD');
    const [slots, offset] = await Promise.all([meetingService.slots(null, { kind: checked }), offsetMinutes()]);
    return slots
      .filter((slot) => slot.available && localDate(slot.start_at, offset) === date)
      .map((slot) => ({ start_at: slot.start_at, end_at: slot.end_at, date, time: slotPartsTz(slot.start_at, offset).time }));
  },

  /** Emails the applicant a code. The same shared OTP service and template the website uses. */
  async requestEmailCode(input: { name: string; email: string }, source: OnboardingSource) {
    const issued = await earnMeetingOtp.requestEmail(input, null);
    await emitEmailVerification(input.email, source);
    // A channel other than the website never echoes a code back, even with no mail provider configured.
    return { ...issued, test_code: null };
  },

  /** Checks the code; the returned grant is what booking, rescheduling and cancelling spend. */
  verifyEmailCode(input: { email: string; code: string }) {
    return earnMeetingOtp.verifyEmail(input);
  },

  /** Books through the website's own booking: same validation, survey checks, re-apply guard, slot lock. */
  async book(input: Record<string, unknown>, source: OnboardingSource) {
    const booked = await earnMeetingService.book(input, { source });
    const offset = await offsetMinutes();
    const row = await MeetingModel.findById(booked.meeting?.id).lean<MeetingRow>();
    return { booked_as: booked.booked_as, status: row ? statusView(row, offset) : null };
  },

  /** The applicant's own meetings, found by a proved email (an unspent grant). */
  async statusByEmailProof(emailToken: string): Promise<ApplicantStatus[]> {
    const proof = await earnMeetingOtp.redeem(emailToken);
    const filter = await emailFilter(String(proof.email));
    const [rows, offset] = await Promise.all([
      MeetingModel.find(filter).sort({ created_at: -1 }).limit(10).lean<MeetingRow[]>(),
      offsetMinutes(),
    ]);
    return rows.map((row) => statusView(row, offset));
  },

  /** The applicant's own meetings, found by the WhatsApp number the conversation is verified on. */
  async statusByPhone(phone: string): Promise<ApplicantStatus[]> {
    const [rows, offset] = await Promise.all([
      MeetingModel.find(phoneFilter(phone)).sort({ created_at: -1 }).limit(10).lean<MeetingRow[]>(),
      offsetMinutes(),
    ]);
    return rows.map((row) => statusView(row, offset));
  },

  /** Staff (portal or MCP) look up one application by its reference. */
  async statusByRequestNo(requestNo: string): Promise<ApplicantStatus | null> {
    const ref = requestNo.trim().toUpperCase();
    if (!ref) throw badInput('Give the request reference, e.g. DUN-HOST-000123');
    const [row, offset] = await Promise.all([MeetingModel.findOne({ request_no: ref }).lean<MeetingRow>(), offsetMinutes()]);
    return row ? statusView(row, offset) : null;
  },

  /** Moves the applicant's active meeting. Proof is an email grant, or the verified WhatsApp sender. */
  async reschedule(proof: ApplicantProof, kind: unknown, requestedAt: string, reason: string | null) {
    const row = await activeRow(proof, assertKind(kind));
    const moved = await meetingService.rescheduleFor(applicantOf(row), row.kind, requestedAt, reason);
    if ('emailToken' in proof) await spendProof(proof.emailToken);
    return statusAfter(moved?.id);
  },

  /** Cancels the applicant's active meeting. */
  async cancel(proof: ApplicantProof, kind: unknown, reason: string | null) {
    const row = await activeRow(proof, assertKind(kind));
    const cancelled = await meetingService.cancelFor(applicantOf(row), row.kind, reason);
    if ('emailToken' in proof) await spendProof(proof.emailToken);
    return statusAfter(cancelled?.id);
  },
};

/** How an applicant proves a meeting is theirs: an email grant (API), or the verified WhatsApp sender (bot). */
export type ApplicantProof = { emailToken: string } | { whatsappPhone: string };

async function activeRow(proof: ApplicantProof, kind: SurveyKind): Promise<MeetingRow> {
  let filter: Record<string, unknown>;
  if ('emailToken' in proof) {
    const grant = await earnMeetingOtp.redeem(proof.emailToken);
    filter = await emailFilter(String(grant.email));
  } else {
    filter = phoneFilter(proof.whatsappPhone);
  }
  const [row] = await activeRowsFor(filter, kind);
  if (!row) throw new GraphQLError('No upcoming onboarding meeting of this type was found for you', { extensions: { code: 'NOT_FOUND' } });
  return row;
}

async function spendProof(token: string): Promise<void> {
  const grant = await earnMeetingOtp.redeem(token);
  await earnMeetingOtp.spend(grant);
}

async function statusAfter(id: string | undefined): Promise<ApplicantStatus | null> {
  if (!id) return null;
  const [row, offset] = await Promise.all([MeetingModel.findById(id).lean<MeetingRow>(), offsetMinutes()]);
  return row ? statusView(row, offset) : null;
}
