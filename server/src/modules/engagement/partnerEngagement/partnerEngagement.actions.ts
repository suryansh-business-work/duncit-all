import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { userContactMethods } from '@modules/access/user/user.contact';
import { audienceListService } from '@modules/crm/marketing/audienceList.service';
import { EngagementPartnerModel, type IEngagementPartner } from './partnerEngagement.model';
import { loadPartner } from './partnerEngagement.detail';

/*
 * The limits and outcomes of the Engagement forms: the twin of
 * `@duncit/forms/schemas` engagement-partner.ts, mirrored here rather than
 * imported (the server does not depend on the forms package). Change both.
 */
export const ENGAGEMENT_CALL_OUTCOMES = ['CONNECTED', 'NO_ANSWER', 'BUSY', 'CALL_BACK', 'NOT_INTERESTED', 'WRONG_NUMBER'] as const;
export const ENGAGEMENT_NOTE_MAX = 1000;
export const ENGAGEMENT_CALL_MINUTES_MAX = 600;
export const ENGAGEMENT_AUDIENCE_NAME_MAX = 120;
export const ENGAGEMENT_AUDIENCE_DESCRIPTION_MAX = 500;
export const ENGAGEMENT_AUDIENCE_MAX_PARTNERS = 1000;

function bad(message: string, field: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });
}

/** The number a call goes to: the partner's own, never one typed by the caller. */
function phoneOf(partner: IEngagementPartner): string {
  if (!partner.user_id) bad('This partner has no Duncit account linked, so a call cannot be logged against them', 'partner_id');
  if (!partner.phone) bad('This partner has no phone number on their record', 'partner_id');
  return partner.phone;
}

/** Bump the row's contact numbers at once, so the table shows the call before the next refresh. */
async function markCalled(partner: IEngagementPartner, at: Date) {
  await EngagementPartnerModel.updateOne(
    { _id: partner._id },
    { $inc: { calls_count: 1 }, $max: { last_contacted_at: at } }
  );
}

export interface LogEngagementCallInput {
  partner_id: string;
  outcome: string;
  minutes?: number | null;
  notes?: string | null;
}

/** A call made from the desk's own phone, logged with how it went. */
export async function logEngagementCall(input: LogEngagementCallInput, actorId: string) {
  if (!(ENGAGEMENT_CALL_OUTCOMES as readonly string[]).includes(input.outcome)) bad('Choose how the call went', 'outcome');
  const minutes = input.minutes ?? 0;
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > ENGAGEMENT_CALL_MINUTES_MAX) {
    bad(`Enter the call length in whole minutes, from 0 to ${ENGAGEMENT_CALL_MINUTES_MAX}`, 'minutes');
  }
  const notes = (input.notes ?? '').trim();
  if (notes.length > ENGAGEMENT_NOTE_MAX) bad(`Keep the notes within ${ENGAGEMENT_NOTE_MAX} characters`, 'notes');
  const partner = await loadPartner(input.partner_id);
  const target = phoneOf(partner);
  const action = await userContactMethods.recordContactAction(
    {
      user_id: String(partner.user_id),
      type: 'CALL',
      target,
      subject: `Engagement call (${partner.kind})`,
      notes,
      status: input.outcome,
      duration_seconds: minutes * 60,
    },
    actorId
  );
  await markCalled(partner, new Date());
  logs.server.info('partner-engagement', 'call-logged', { partner: String(partner._id), outcome: input.outcome });
  return action;
}

/** A recorded call through Duncit's line: the desk's phone rings first, then the partner's. */
export async function startEngagementCall(partnerId: string, notes: string | null | undefined, actorId: string) {
  const partner = await loadPartner(partnerId);
  const target = phoneOf(partner);
  const trimmed = (notes ?? '').trim();
  if (trimmed.length > ENGAGEMENT_NOTE_MAX) bad(`Keep the notes within ${ENGAGEMENT_NOTE_MAX} characters`, 'notes');
  const action = await userContactMethods.startRecordedCall({ user_id: String(partner.user_id), target, notes: trimmed }, actorId);
  await markCalled(partner, new Date());
  return action;
}

export interface EngagementAudienceInput {
  name: string;
  description?: string | null;
  partner_ids: string[];
}

/**
 * Hand a list of partners to Marketing: a FIXED in-app audience holding their
 * accounts, owned by the Engagement desk, which Marketing can then campaign to.
 * Partners with no linked account are left out and counted.
 */
export async function createEngagementAudience(input: EngagementAudienceInput, actorId: string) {
  const name = (input.name ?? '').trim();
  if (!name) bad('Give the audience a name', 'name');
  if (name.length > ENGAGEMENT_AUDIENCE_NAME_MAX) bad(`Keep the name within ${ENGAGEMENT_AUDIENCE_NAME_MAX} characters`, 'name');
  const description = (input.description ?? '').trim();
  if (description.length > ENGAGEMENT_AUDIENCE_DESCRIPTION_MAX) {
    bad(`Keep the description within ${ENGAGEMENT_AUDIENCE_DESCRIPTION_MAX} characters`, 'description');
  }
  const ids = [...new Set(input.partner_ids ?? [])].filter((id) => Types.ObjectId.isValid(id));
  if (ids.length === 0) bad('Select at least one partner', 'partner_ids');
  if (ids.length > ENGAGEMENT_AUDIENCE_MAX_PARTNERS) bad(`Select at most ${ENGAGEMENT_AUDIENCE_MAX_PARTNERS} partners at a time`, 'partner_ids');

  const partners = await EngagementPartnerModel.find({ _id: { $in: ids.map((id) => new Types.ObjectId(id)) } })
    .select('user_id')
    .lean<{ user_id: Types.ObjectId | null }[]>();
  const userIds = [...new Set(partners.filter((p) => p.user_id).map((p) => String(p.user_id)))];
  if (userIds.length === 0) bad('None of the selected partners has a Duncit account to add', 'partner_ids');

  const list = await audienceListService.createFixedFromUsers(
    { name, description, owner: 'Engagement', owner_user_id: actorId },
    userIds,
    actorId
  );
  logs.server.info('partner-engagement', 'audience-created', { list: list.id, people: list.member_count });
  return { list_id: list.id, name: list.name, added: list.member_count, skipped: ids.length - list.member_count };
}
