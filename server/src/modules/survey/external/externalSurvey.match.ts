import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import { CRM_LEAD_ENTITY_TYPES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { leadContactValues, type LeadContact } from '@modules/crm/leadUserMatch/leadUserMatch';
import { escapeRegExp } from '@utils/regex';
import { ExternalSurveyModel, ExternalSurveyResponseModel, type IExternalSurvey, type IExternalSurveyResponse } from './externalSurvey.model';
import { toResponsePub } from './externalSurvey.present';

/**
 * Who a verified respondent is in Duncit: the account holding their email,
 * and every CRM lead whose contacts list it.
 *
 * Only a VERIFIED email is ever matched. An unverified one is just text a
 * stranger typed, and attaching it to somebody's lead would let anyone write
 * answers onto another person's record.
 */

export interface MatchedLead {
  entity_type: CrmLeadEntityType;
  lead_id: string;
  name: string;
}

export interface RespondentMatch {
  user_id: string | null;
  leads: MatchedLead[];
}

/** Lead emails are typed by staff in any case, so the lookup ignores case. */
const emailRegex = (email: string) => new RegExp(`^${escapeRegExp(email)}$`, 'i');

export async function matchRespondent(email: string): Promise<RespondentMatch> {
  const lower = email.trim().toLowerCase();
  const [user, ...leadSets] = await Promise.all([
    UserModel.findOne({ 'auth.email': lower }).select('_id').lean(),
    ...CRM_LEAD_ENTITY_TYPES.map((type) =>
      LEAD_MODELS[type].collection
        .find({ 'contacts.email': emailRegex(lower) }, { projection: { [LEAD_NAME_FIELDS[type]]: 1 }, limit: 20 })
        .toArray()
        .then((rows) => rows.map((row) => ({ entity_type: type, lead_id: String(row._id), name: String(row[LEAD_NAME_FIELDS[type]] ?? '') })))
    ),
  ]);
  return { user_id: user ? String(user._id) : null, leads: leadSets.flat() };
}

/** Verified responses for these emails, newest first, each with its survey's questions. */
async function verifiedResponsesFor(emails: readonly string[]) {
  if (emails.length === 0) return [];
  const rows = await ExternalSurveyResponseModel.find({ email: { $in: emails }, email_verified: true })
    .sort({ completed_at: -1 })
    .limit(100)
    .lean<IExternalSurveyResponse[]>();
  const surveyIds = [...new Set(rows.map((r) => String(r.survey_id)))];
  const surveys = await ExternalSurveyModel.find({ _id: { $in: surveyIds } })
    .select('title code questions')
    .lean<IExternalSurvey[]>();
  const byId = new Map(surveys.map((s) => [String(s._id), s]));
  return rows.map((r) => toResponsePub(r, byId.get(String(r.survey_id)) ?? null));
}

const isLeadType = (value: string): value is CrmLeadEntityType => (CRM_LEAD_ENTITY_TYPES as readonly string[]).includes(value);

/** A CRM lead's External Surveys tab: verified answers given with any of its contacts' emails. */
export async function crmLeadExternalSurveys(entityType: string, leadId: string) {
  if (!isLeadType(entityType)) {
    throw new GraphQLError('Unknown lead type', { extensions: { code: 'BAD_USER_INPUT', field: 'entity_type' } });
  }
  if (!Types.ObjectId.isValid(leadId)) throw new GraphQLError('Lead not found', { extensions: { code: 'NOT_FOUND' } });
  const lead = await LEAD_MODELS[entityType].collection.findOne({ _id: new Types.ObjectId(leadId) }, { projection: { contacts: 1 } });
  if (!lead) throw new GraphQLError('Lead not found', { extensions: { code: 'NOT_FOUND' } });
  const { emails } = leadContactValues(Array.isArray(lead.contacts) ? (lead.contacts as LeadContact[]) : []);
  return verifiedResponsesFor(emails);
}

/** A user's external survey answers on the Admin user page: verified with their account email. */
export async function userExternalSurveyResponses(userId: string) {
  if (!Types.ObjectId.isValid(userId)) return [];
  const user = await UserModel.findById(userId).select('auth.email').lean<{ auth?: { email?: string | null } }>();
  const email = user?.auth?.email?.trim().toLowerCase();
  return email ? verifiedResponsesFor([email]) : [];
}
