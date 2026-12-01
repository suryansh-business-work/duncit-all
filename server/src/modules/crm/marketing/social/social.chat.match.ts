import { GraphQLError } from 'graphql';
import { Types, isValidObjectId } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { isSocialHandle } from '@utils/social-handle';
import { emailKey, phoneKey } from '../leads/marketingLead.keys';
import { MarketingLeadModel } from '../leads/marketingLead.model';
import { profileUrl } from './social.chat.leadNames';
import { SocialConversationModel, SocialMessageModel, type SocialConversationDoc, type SocialMessageDoc } from './social.conversation.model';
import { pubMessages } from './social.conversations';
import { SocialAccountModel } from './social.model';
import type { SocialPlatform } from './social.types';

/**
 * The social chats of one person, for the Chats tab on a CRM lead, a WhatsApp
 * lead and a user: a chat is theirs when the handle on their record is who we
 * talked to, when they wrote that record's phone or email in the chat, or when
 * the Marketing lead the chat was linked to carries the same phone, email or
 * handle. A shared name is never enough: two people have the same name.
 */
export const CHAT_SUBJECTS = ['USER', 'VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'WA_LEAD'] as const;
export type ChatSubject = (typeof CHAT_SUBJECTS)[number];
export type ChatMatchField = 'HANDLE' | 'PHONE' | 'EMAIL' | 'MARKETING_LEAD';

interface Identity {
  handles: Partial<Record<SocialPlatform, string[]>>;
  phones: string[];
  emails: string[];
}

const MAX_CHATS = 50;
const THREAD_MESSAGES = 200;
const PHONE_KEY_DIGITS = 10;

/** The network a profile address is on, by its host. */
const HOST_PLATFORM: Readonly<Record<string, SocialPlatform>> = {
  'instagram.com': 'INSTAGRAM',
  'facebook.com': 'FACEBOOK',
  'm.facebook.com': 'FACEBOOK',
  'x.com': 'X',
  'twitter.com': 'X',
};

/** "https://www.instagram.com/Cafe.In/?x=1" is Instagram's cafe.in; null for any other address. */
export function profileOf(raw: string): { platform: SocialPlatform; handle: string } | null {
  const value = raw.trim();
  const address = value.includes('://') ? value : `https://${value}`;
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  const platform = new Map(Object.entries(HOST_PLATFORM)).get(url.hostname.toLowerCase().replace(/^www\./, ''));
  const handle = url.pathname.split('/')[1].replace(/^@/, '').toLowerCase();
  return platform && isSocialHandle(handle) ? { platform, handle } : null;
}

const unique = (values: readonly string[]): string[] => [...new Set(values.filter(Boolean))];
const phoneKeys = (values: readonly (string | null | undefined)[]): string[] =>
  unique(values.map((value) => phoneKey(value ?? ''))).filter((key) => key.length === PHONE_KEY_DIGITS);
const emailKeys = (values: readonly (string | null | undefined)[]): string[] => unique(values.map((value) => emailKey(value ?? '')));

function handlesOf(addresses: readonly (string | null | undefined)[], bareInstagram = ''): Identity['handles'] {
  const handles: Identity['handles'] = {};
  const add = (platform: SocialPlatform, handle: string) => {
    handles[platform] = unique([...(handles[platform] ?? []), handle]);
  };
  for (const address of addresses) {
    const profile = profileOf(address ?? '');
    if (profile) add(profile.platform, profile.handle);
  }
  const bare = bareInstagram.trim().replace(/^@/, '').toLowerCase();
  if (bare && isSocialHandle(bare)) add('INSTAGRAM', bare);
  return handles;
}

export interface LeadRow {
  contacts?: { name?: string | null; mobile_number?: string | null; whatsapp_number?: string | null; email?: string | null }[];
  instagram_link?: string | null;
  social_links?: { url?: string | null }[];
  profile_links?: string[];
  handle?: string | null;
  primary_platform?: string | null;
}

/** A creator's bare handle counts only when their record says it is their Instagram. */
const creatorHandle = (lead: LeadRow): string => (/^instagram$/i.test(lead.primary_platform ?? '') ? lead.handle ?? '' : '');

/** The handles a lead's record names, by network. */
export function leadHandles(lead: LeadRow): Identity['handles'] {
  const addresses = [lead.instagram_link, ...(lead.social_links ?? []).map((link) => link.url), ...(lead.profile_links ?? [])];
  // An Instagram link is often typed as the bare handle.
  const bare = lead.instagram_link && !profileOf(lead.instagram_link) ? lead.instagram_link : creatorHandle(lead);
  return handlesOf(addresses, bare);
}

async function leadIdentity(subject: keyof typeof LEAD_MODELS, id: string): Promise<Identity | null> {
  const model = LEAD_MODELS[subject] as unknown as typeof LEAD_MODELS.VENUE_LEAD;
  const lead = (await model
    .findById(id)
    .select('contacts instagram_link social_links profile_links handle primary_platform')
    .lean()) as LeadRow | null;
  if (!lead) return null;
  const contacts = lead.contacts ?? [];
  return {
    handles: leadHandles(lead),
    phones: phoneKeys(contacts.flatMap((contact) => [contact.mobile_number, contact.whatsapp_number])),
    emails: emailKeys(contacts.map((contact) => contact.email)),
  };
}

async function waLeadIdentity(id: string): Promise<Identity | null> {
  const lead = await WaUserLeadModel.findById(id).select('phone').lean();
  return lead ? { handles: {}, phones: phoneKeys([lead.phone]), emails: [] } : null;
}

interface UserRow {
  auth?: { email?: string | null; phone?: { number?: string | null } | null };
  profile_links?: { url?: string | null }[];
}

/** The handles an account's profile links name, by network. */
export const accountHandles = (links: UserRow['profile_links']): Identity['handles'] => handlesOf((links ?? []).map((link) => link.url));

async function userIdentity(id: string): Promise<Identity | null> {
  const user = await UserModel.findById(id).select('auth.email auth.phone.number profile_links').lean<UserRow | null>();
  if (!user) return null;
  return {
    handles: accountHandles(user.profile_links),
    phones: phoneKeys([user.auth?.phone?.number]),
    emails: emailKeys([user.auth?.email]),
  };
}

function identityOf(subject: ChatSubject, id: string): Promise<Identity | null> {
  if (!isValidObjectId(id)) return Promise.resolve(null);
  if (subject === 'USER') return userIdentity(id);
  return subject === 'WA_LEAD' ? waLeadIdentity(id) : leadIdentity(subject, id);
}

/** The Marketing leads that are the same person, whose linked chats are theirs too. */
async function marketingLeadIds(identity: Identity): Promise<string[]> {
  const or = [
    ...(identity.phones.length > 0 ? [{ phone_keys: { $in: identity.phones } }] : []),
    ...(identity.emails.length > 0 ? [{ email_keys: { $in: identity.emails } }] : []),
    ...(identity.handles.INSTAGRAM ? [{ instagram_handle: { $in: identity.handles.INSTAGRAM } }] : []),
  ];
  if (or.length === 0) return [];
  const leads = await MarketingLeadModel.find({ $or: or }).select('_id').lean();
  return leads.map((lead) => String(lead._id));
}

function filtersOf(identity: Identity, leadIds: readonly string[]): Record<string, unknown>[] {
  return [
    ...Object.entries(identity.handles).map(([platform, handles]) => ({ platform, 'participant.username': { $in: handles } })),
    ...(identity.phones.length > 0 ? [{ contact_phones: { $in: identity.phones } }] : []),
    ...(identity.emails.length > 0 ? [{ contact_emails: { $in: identity.emails } }] : []),
    ...(leadIds.length > 0 ? [{ marketing_lead_id: { $in: leadIds } }] : []),
  ];
}

/** What tied the chat to the person, said beside it so whoever reads it can judge. */
function matchedOn(chat: SocialConversationDoc, identity: Identity, leadIds: readonly string[]): ChatMatchField[] {
  const handle = chat.participant.username.toLowerCase();
  // A chat from before the contacts were kept has neither list.
  const wrote = (written: readonly string[] | undefined, known: readonly string[]) => (written ?? []).some((key) => known.includes(key));
  const fields: [ChatMatchField, boolean][] = [
    ['HANDLE', (identity.handles[chat.platform] ?? []).includes(handle)],
    ['PHONE', wrote(chat.contact_phones, identity.phones)],
    ['EMAIL', wrote(chat.contact_emails, identity.emails)],
    ['MARKETING_LEAD', leadIds.includes(String(chat.marketing_lead_id))],
  ];
  return fields.filter(([, matched]) => matched).map(([field]) => field);
}

/** A chat mapped to this lead (social.chat.leads.ts), whatever its handle says. */
const isMappedTo = (chat: SocialConversationDoc, subject: ChatSubject, id: string): boolean => chat.lead_map?.type === subject && String(chat.lead_map.id) === id;

async function find(subject: ChatSubject, id: string, only?: string) {
  const identity = await identityOf(subject, id);
  if (!identity) throw new GraphQLError('This person is not known', { extensions: { code: 'NOT_FOUND' } });
  const leadIds = await marketingLeadIds(identity);
  const mapped = subject === 'USER' ? [] : [{ 'lead_map.type': subject, 'lead_map.id': new Types.ObjectId(id) }];
  const or = [...filtersOf(identity, leadIds), ...mapped];
  if (or.length === 0) return [];
  const chats = await SocialConversationModel.find({ $or: or, ...(only ? { _id: only } : {}) })
    // Handles are stored as the network spells them; a strength of 2 compares them without regard to case.
    .collation({ locale: 'en', strength: 2 })
    .sort({ last_message_at: -1 })
    .limit(MAX_CHATS)
    .lean<SocialConversationDoc[]>();
  return chats.map((chat) => ({ chat, matched_on: matchedOn(chat, identity, leadIds), mapped: isMappedTo(chat, subject, id) }));
}

/** Every social chat of this lead or user, latest first. */
export async function chatHistory(subject: ChatSubject, id: string) {
  const found = await find(subject, id);
  const accounts = await SocialAccountModel.find({ _id: { $in: found.map(({ chat }) => chat.account_id) } }).select('name handle').lean();
  const names = new Map(accounts.map((account) => [String(account._id), account.name || account.handle]));
  return found.map(({ chat, matched_on, mapped }) => ({
    conversation_id: String(chat._id),
    platform: chat.platform,
    account_name: names.get(chat.account_id) ?? '',
    participant: {
      external_id: chat.participant.external_id,
      username: chat.participant.username,
      name: chat.participant.name,
      avatar_url: chat.participant.avatar_url,
      profile_url: profileUrl(chat.platform, chat.participant.username),
    },
    last_message_at: chat.last_message_at?.toISOString() ?? null,
    last_message_text: chat.last_message_text,
    status: chat.status,
    chat_score: chat.chat_score ?? null,
    chat_label: chat.chat_label ?? null,
    chat_score_reason: chat.chat_score_reason ?? '',
    matched_on,
    mapped,
  }));
}

/** One of those chats' messages, oldest first; refused for a chat that is not this person's. */
export async function chatHistoryThread(subject: ChatSubject, id: string, conversationId: string) {
  const [match] = isValidObjectId(conversationId) ? await find(subject, id, conversationId) : [];
  if (!match) throw new GraphQLError('This chat is not this person’s', { extensions: { code: 'NOT_FOUND' } });
  const messages = await SocialMessageModel.find({ conversation_id: conversationId }).sort({ sent_at: -1 }).limit(THREAD_MESSAGES).lean<SocialMessageDoc[]>();
  return pubMessages([...messages].reverse(), match.chat.platform);
}
