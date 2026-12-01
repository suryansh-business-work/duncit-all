import type { ClientSession, Types } from 'mongoose';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { LeadAiThreadModel } from '@modules/crm/leadAi/leadAi.model';
import { CrmLeadMediaModel } from '@modules/crm/leadMedia/leadMedia.model';
import { AudienceMemberModel } from '@modules/crm/marketing/audienceMember.model';
import { AppRecipientModel } from '@modules/crm/marketing/campaigns/app/appCampaignRecipient.model';
import { EmailCampaignRecipientModel } from '@modules/crm/marketing/emailCampaignRecipient.model';
import { MarketingLeadModel } from '@modules/crm/marketing/leads/marketingLead.model';
import { SocialConversationModel } from '@modules/crm/marketing/social/social.conversation.model';
import { WaCampaignRecipientModel } from '@modules/crm/marketing/waCampaignRecipient.model';
import { ReminderModel } from '@modules/crm/reminder/reminder.model';
import { WebsitePageModel } from '@modules/crm/websitePage/websitePage.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { LeadSurveyEntryModel } from '@modules/survey/leadSurveyEntry.model';
import { inSequence } from '@utils/in-sequence';

/**
 * The records that hang off a CRM lead by (lead type, lead id). A moved lead
 * keeps its id, so each only needs its lead type changed — the call and email
 * logs, reminders, the audience lists it is stored in, the campaign messages it
 * was sent, logos and images, Ask AI threads, social chats mapped to it, website pages, survey answers and the Marketing lead it was promoted from all follow it.
 */

/** The write used to re-point records; each model's own generic signature differs only in its document type. */
interface Repointable {
  updateMany(filter: Record<string, unknown>, update: Record<string, unknown>, options: { session?: ClientSession }): PromiseLike<unknown>;
  countDocuments(filter: Record<string, unknown>): { session(session: ClientSession | null): PromiseLike<number> };
}

interface LinkedRecords {
  model: Repointable;
  /** The field holding the lead type. */
  typeField: string;
  /** The field holding the lead id. */
  idField: string;
  /** A second field that says the same, on records kept for people of every kind. */
  alsoField?: string;
  /** What these records are, for the moved lead's note. */
  label: string;
  /** The lead types these records exist for; absent = all five. */
  kinds?: readonly CrmLeadEntityType[];
}

const LINKED: readonly LinkedRecords[] = [
  { model: CommunicationLogModel as unknown as Repointable, typeField: 'entity_type', idField: 'entity_id', label: 'call and email logs' },
  { model: ReminderModel as unknown as Repointable, typeField: 'entity_type', idField: 'lead_id', label: 'reminders' },
  { model: AudienceMemberModel as unknown as Repointable, typeField: 'entity_type', idField: 'entity_id', label: 'audience lists' },
  { model: EmailCampaignRecipientModel as unknown as Repointable, typeField: 'lead_type', idField: 'lead_id', alsoField: 'person_type', label: 'campaign emails' },
  { model: WaCampaignRecipientModel as unknown as Repointable, typeField: 'lead_type', idField: 'lead_id', alsoField: 'person_type', label: 'campaign WhatsApp messages' },
  { model: AppRecipientModel as unknown as Repointable, typeField: 'person_type', idField: 'person_id', label: 'app campaigns' },
  { model: CrmLeadMediaModel as unknown as Repointable, typeField: 'entity_type', idField: 'lead_id', label: 'logos and images' },
  { model: LeadAiThreadModel as unknown as Repointable, typeField: 'entity_type', idField: 'lead_id', label: 'Ask AI threads' },
  { model: SocialConversationModel as unknown as Repointable, typeField: 'lead_map.type', idField: 'lead_map.id', label: 'social chats' },
  {
    model: WebsitePageModel as unknown as Repointable,
    typeField: 'entity_type',
    idField: 'lead_id',
    label: 'website pages',
    kinds: ['VENUE_LEAD', 'HOST_LEAD'],
  },
  {
    model: LeadSurveyEntryModel as unknown as Repointable,
    typeField: 'entity',
    idField: 'lead_id',
    label: 'survey answers',
    kinds: ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD'],
  },
];

const servesType = (records: LinkedRecords, type: CrmLeadEntityType) => !records.kinds || records.kinds.includes(type);

/** Records the target type has no place for stay under the old type, so a move back finds them again. */
const canFollow = (records: LinkedRecords, from: CrmLeadEntityType, to: CrmLeadEntityType) => servesType(records, from) && servesType(records, to);

/** Re-point every record the target type can show at the moved lead. */
export async function repointLinkedRecords(from: CrmLeadEntityType, to: CrmLeadEntityType, leadId: Types.ObjectId, session?: ClientSession): Promise<void> {
  const following = LINKED.filter((records) => canFollow(records, from, to));
  await inSequence(following, async (records) => {
    const set = { [records.typeField]: to, ...(records.alsoField ? { [records.alsoField]: to } : {}) };
    await records.model.updateMany({ [records.typeField]: from, [records.idField]: leadId }, { $set: set }, { session });
  });
  // The Marketing lead it was promoted from links to the CRM record by its type.
  await MarketingLeadModel.updateMany({ 'crm_ref.id': String(leadId) }, { $set: { 'crm_ref.lead_type': to } }, { session });
}

/** "website pages (2)" for each kind of record that cannot follow the lead to the target type. */
export async function recordsLeftBehind(from: CrmLeadEntityType, to: CrmLeadEntityType, leadId: Types.ObjectId, session?: ClientSession): Promise<string[]> {
  const left: string[] = [];
  for (const records of LINKED) {
    if (!servesType(records, from) || canFollow(records, from, to)) continue;
    const count = await records.model.countDocuments({ [records.typeField]: from, [records.idField]: leadId }).session(session ?? null);
    if (count > 0) left.push(`${records.label} (${count})`);
  }
  return left;
}

/**
 * A host lead that stops being one can no longer be a venue's linked host:
 * the links are removed, and the venues' names are returned for the note.
 */
export async function unlinkHostFromVenues(hostId: Types.ObjectId, session?: ClientSession): Promise<string[]> {
  const venues = await VenueLeadModel.find({ linked_host_ids: hostId }, { venue_name: 1 })
    .session(session ?? null)
    .lean<Array<{ venue_name?: string }>>();
  if (venues.length === 0) return [];
  await VenueLeadModel.updateMany({ linked_host_ids: hostId }, { $pull: { linked_host_ids: hostId } }, { session });
  return venues.map((venue) => venue.venue_name ?? '').filter(Boolean);
}

const idsIn = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

/**
 * Names for the ids a note would otherwise show raw — the categories and the
 * linked host leads of a lead whose target type has no place for them.
 */
export async function namesForNote(source: Record<string, unknown>, hasPath: (path: string) => boolean, session?: ClientSession): Promise<Record<string, string>> {
  const categoryIds = ['category_ids', 'sub_category_ids'].filter((field) => !hasPath(field)).flatMap((field) => idsIn(source[field]));
  const hostIds = idsIn(source.linked_host_ids);
  const names: Record<string, string> = {};
  if (categoryIds.length > 0) {
    const categories = await CategoryModel.find({ _id: { $in: categoryIds } }, { name: 1 })
      .session(session ?? null)
      .lean<Array<{ _id: unknown; name?: string }>>();
    for (const category of categories) names[String(category._id)] = category.name ?? '';
  }
  if (hostIds.length > 0) {
    const hosts = await HostLeadModel.find({ _id: { $in: hostIds } }, { host_name: 1 })
      .session(session ?? null)
      .lean<Array<{ _id: unknown; host_name?: string }>>();
    for (const host of hosts) names[String(host._id)] = host.host_name ?? '';
  }
  return names;
}
