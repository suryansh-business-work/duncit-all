import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { findInstagramDuplicates, findLeadDuplicates } from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { searchCrmLeads } from '@modules/crm/leadQuality/leadQuality.search';
import { leadQualityService } from '@modules/crm/leadQuality/leadQuality.service';
import { oneOf } from '@utils/one-of';
import { escapeRegExp } from '@utils/regex';
import { userActor } from '../runs/marketingRun.service';
import { loadDmAutomation } from './social.automation.settings';
import { isCrmLead, leadModel, phoneTail, profileUrl, waLeads, waName, type WaRow } from './social.chat.leadNames';
import { leadHandles } from './social.chat.match';
import { SocialConversationModel, type SocialConversationDoc } from './social.conversation.model';
import { SOCIAL_CHAT_LEAD_TYPES, type SocialChatLeadType } from './social.types';

/**
 * A chat mapped to the lead the person is: picked by a marketer, or matched by
 * itself when the handle, phone or email of the chat is on exactly one lead. A
 * shared name is never enough. Mapping a CRM lead also puts the person's
 * profile on it, so the lead's own page, its Chats tab and every audience built
 * from it know the handle. Nothing a person typed on the lead is overwritten:
 * an empty Instagram link is filled, anything else is added as a social link.
 */
const COMPONENT = 'social-chat-leads';
const OPTIONS = 20;
const MAX_SOCIAL_LINKS = 20;

const isLeadType = oneOf<SocialChatLeadType>(SOCIAL_CHAT_LEAD_TYPES);

/** How a person was matched to a lead; empty for one found by searching. */
export type LeadMatch = 'HANDLE' | 'PHONE' | 'EMAIL';

export interface LeadOption {
  type: SocialChatLeadType;
  lead_id: string;
  name: string;
  /** Where they are, or the end of a WhatsApp lead's number. */
  detail: string;
  matched_on: LeadMatch[];
}

/** What became of the person's profile on the lead. */
export const SOCIAL_LINK_OUTCOMES = ['ADDED', 'ALREADY_THERE', 'NO_PROFILE', 'NOT_KEPT', 'FULL'] as const;
export type SocialLinkOutcome = (typeof SOCIAL_LINK_OUTCOMES)[number];

type Chat = Pick<SocialConversationDoc, 'platform' | 'participant' | 'contact_emails' | 'contact_phones'>;

function notFound(what: string): never {
  throw new GraphQLError(`${what} not found`, { extensions: { code: 'NOT_FOUND' } });
}

async function loadChat(id: string): Promise<SocialConversationDoc> {
  const doc = isValidObjectId(id) ? await SocialConversationModel.findById(id).lean<SocialConversationDoc>() : null;
  return doc ?? notFound('Conversation');
}

const waOption = (lead: WaRow, matched_on: LeadMatch[] = []): LeadOption => ({
  type: 'WA_LEAD',
  lead_id: String(lead._id),
  name: waName(lead),
  detail: phoneTail(lead.phone),
  matched_on,
});

const key = ({ type, lead_id: id }: Pick<LeadOption, 'type' | 'lead_id'>): string => `${type}:${id}`;

/** The same lead found twice is one option that says both ways. */
function merged(found: readonly LeadOption[]): LeadOption[] {
  const byLead = new Map<string, LeadOption>();
  for (const option of found) {
    const known = byLead.get(key(option));
    byLead.set(key(option), known ? { ...known, matched_on: [...new Set([...known.matched_on, ...option.matched_on])] } : option);
  }
  return [...byLead.values()];
}

/** Every lead that is this person: by the handle on it, or by a phone or email they wrote in the chat. */
export async function matchingLeads(chat: Chat): Promise<LeadOption[]> {
  const { contact_phones: phones = [], contact_emails: emails = [] } = chat;
  const handle = chat.platform === 'INSTAGRAM' ? chat.participant.username : '';
  const contacts = [...phones.map((phone) => ({ mobile_number: phone })), ...emails.map((email) => ({ email }))];
  const [byHandle, byContact, byWhatsapp] = await Promise.all([
    handle ? findInstagramDuplicates(handle) : [],
    contacts.length > 0 ? findLeadDuplicates({ contacts }) : [],
    phones.length > 0 ? waLeads({ phone: { $in: phones.map((phone) => new RegExp(`${escapeRegExp(phone)}$`)) } }) : [],
  ]);
  return merged([
    ...byHandle.map((lead): LeadOption => ({ type: lead.entity_type, lead_id: lead.lead_id, name: lead.lead_name, detail: lead.city, matched_on: ['HANDLE'] })),
    ...byContact.map(
      (lead): LeadOption => ({ type: lead.entity_type, lead_id: lead.lead_id, name: lead.lead_name, detail: lead.city, matched_on: [lead.field === 'EMAIL' ? 'EMAIL' : 'PHONE'] })
    ),
    ...byWhatsapp.map((lead) => waOption(lead, ['PHONE'])),
  ]);
}

async function searchWa(search: string): Promise<LeadOption[]> {
  const rx = new RegExp(escapeRegExp(search), 'i');
  const rows = await waLeads(search ? { $or: [{ name: rx }, { push_name: rx }, { phone: rx }] } : {}, OPTIONS);
  return rows.map((row) => waOption(row));
}

async function searchCrm(types: readonly CrmLeadEntityType[], search: string): Promise<LeadOption[]> {
  if (types.length === 0) return [];
  const { rows } = await searchCrmLeads({ entity_types: types, search, sort: 'NEWEST', page_size: OPTIONS });
  return rows.map((row) => ({ type: row.entity_type, lead_id: row.id, name: row.name, detail: row.city, matched_on: [] }));
}

/** The leads a chat may be mapped to: first those that already are this person, then what was searched for (or the newest). */
export async function leadOptions(conversationId: string, type: SocialChatLeadType | null | undefined, search: string): Promise<LeadOption[]> {
  const chat = await loadChat(conversationId);
  const types = type ? [type] : [...SOCIAL_CHAT_LEAD_TYPES];
  const asked = search.trim();
  const [matches, crm, wa] = await Promise.all([matchingLeads(chat), searchCrm(types.filter(isCrmLead), asked), types.includes('WA_LEAD') ? searchWa(asked) : []]);
  const mine = asked ? [] : matches.filter((option) => types.includes(option.type));
  const ways = new Map(matches.map((option) => [key(option), option.matched_on]));
  const found = [...crm, ...wa].map((option) => ({ ...option, matched_on: ways.get(key(option)) ?? [] }));
  return merged([...mine, ...found]).slice(0, OPTIONS);
}

/** Whether the person's profile is on the lead already; refused for a lead that is gone. */
async function hasProfile(type: CrmLeadEntityType, id: string, { platform, participant }: Chat): Promise<boolean> {
  const lead = await leadModel(type).findById(id).select('instagram_link social_links profile_links handle primary_platform').lean();
  if (!lead) notFound('Lead');
  return Boolean(leadHandles(lead)[platform]?.includes(participant.username.toLowerCase()));
}

/** Put the person's profile on the lead, unless it is there. An empty Instagram link is filled; anything else becomes a social link. */
async function addProfile(type: SocialChatLeadType, id: string, chat: Chat): Promise<SocialLinkOutcome> {
  if (!isCrmLead(type)) return 'NOT_KEPT';
  const url = profileUrl(chat.platform, chat.participant.username);
  if (!url) return 'NO_PROFILE';
  if (await hasProfile(type, id, chat)) return 'ALREADY_THERE';
  if (chat.platform === 'INSTAGRAM') {
    const filled = await leadModel(type).updateOne({ _id: id, instagram_link: { $in: ['', null] } }, { $set: { instagram_link: url } });
    if (filled.modifiedCount > 0) return 'ADDED';
  }
  const name = chat.platform === 'INSTAGRAM' ? 'Instagram' : 'X';
  const added = await leadModel(type).updateOne(
    { _id: id, instagram_link: { $ne: url }, 'social_links.url': { $ne: url }, [`social_links.${MAX_SOCIAL_LINKS - 1}`]: { $exists: false } },
    { $push: { social_links: { name, url } } }
  );
  if (added.modifiedCount > 0) return 'ADDED';
  // Not added: somebody mapping the same chat put it there first, or the lead has no room left.
  return (await hasProfile(type, id, chat)) ? 'ALREADY_THERE' : 'FULL';
}

async function leadExists(type: SocialChatLeadType, id: string): Promise<boolean> {
  if (!isValidObjectId(id)) return false;
  return (await (isCrmLead(type) ? leadModel(type).find({ _id: id }).select('_id').lean() : waLeads({ _id: id }))).length > 0;
}

/** Map the chat to a lead, and put the person's profile on it when asked to. */
export async function mapChat(
  input: { conversation_id: string; type: string; lead_id: string; update_social: boolean },
  user: { id: string; email?: string | null }
): Promise<SocialLinkOutcome | null> {
  const chat = await loadChat(input.conversation_id);
  const { type, lead_id: id } = input;
  if (!isLeadType(type)) throw new GraphQLError('That kind of lead does not exist.', { extensions: { code: 'BAD_USER_INPUT' } });
  if (!(await leadExists(type, id))) notFound('Lead');
  const actor = await userActor(user);
  await SocialConversationModel.updateOne(
    { _id: chat._id },
    { $set: { lead_map: { type, id, auto: false, by_user_id: user.id, by_name: actor.name || actor.email || '', at: new Date() }, lead_map_off: false } }
  );
  const outcome = input.update_social ? await addProfile(type, id, chat) : null;
  if (outcome === 'ADDED' && isCrmLead(type)) await leadQualityService.refreshAfterSave(type, id, 'UPDATE');
  logs.server.info(COMPONENT, 'map', { conversation_id: input.conversation_id, lead_type: type, lead_id: id, social: outcome, by: user.id });
  return outcome;
}

/** Take the mapping off. It is not matched by itself again; the lead keeps the profile that was put on it. */
export async function unmapChat(id: string, user: { id: string }): Promise<void> {
  await loadChat(id);
  await SocialConversationModel.updateOne({ _id: id }, { $set: { lead_map: null, lead_map_off: true } });
  logs.server.info(COMPONENT, 'unmap', { conversation_id: id, by: user.id });
}

/** A chat nobody mapped, whose handle, phone or email is on exactly one lead, is that lead's. */
export async function autoMapChat(id: string): Promise<boolean> {
  if (!(await loadDmAutomation()).auto_map_leads) return false;
  const open = { _id: id, lead_map: null, lead_map_off: { $ne: true } };
  const chat = await SocialConversationModel.findOne(open).select('platform participant contact_emails contact_phones').lean<SocialConversationDoc>();
  if (!chat) return false;
  const [only, ...others] = await matchingLeads(chat);
  if (!only || others.length > 0) return false;
  const mapped = await SocialConversationModel.updateOne(open, { $set: { lead_map: { type: only.type, id: only.lead_id, auto: true, by_user_id: '', by_name: '', at: new Date() } } });
  return mapped.modifiedCount > 0;
}
