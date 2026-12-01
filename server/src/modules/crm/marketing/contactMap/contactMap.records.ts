import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { isValidPhone, toE164 } from '@modules/crm/call/phone';
import { CRM_LEAD_ENTITY_TYPES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import { duncitUserIds } from '@modules/crm/whatsapp/whatsapp.users';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { isInstagramHandle, normalizeInstagramHandle } from '@utils/social-handle';
import { askInChunks } from '../campaigns/reach/reach.types';
import { IgLeadModel } from '../igLeads/igLead.model';
import { emailKey } from '../leads/marketingLead.keys';
import { MarketingLeadModel } from '../leads/marketingLead.model';
import { accountHandles, leadHandles, type LeadRow } from '../social/social.chat.match';
import { SocialConversationModel } from '../social/social.conversation.model';
import { destinationFor } from '../waCampaign.recipients';
import type { ContactKeys, ContactRecord } from './contactMap.types';

/**
 * Every record in Duncit that says how a person is reached: accounts, CRM
 * leads, Marketing and Instagram leads, Instagram chats, hosts and venue
 * owners. Orders, payments, tickets and staff records are left out on purpose:
 * people gave those contacts for something other than marketing.
 */

type Texts = readonly (string | null | undefined)[];

const unique = (values: readonly string[]): string[] => [...new Set(values.filter(Boolean))];
/** A name as it is stored; '' where an older record has none. */
const nameOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const emailsOf = (values: Texts): string[] => unique(values.map((value) => emailKey(value ?? '')));

/** Numbers as WhatsApp writes them, so one typed with a country code and one without meet. */
const numbersOf = (values: Texts, dial: string): string[] =>
  unique(
    values
      .map((value) => toE164(value ?? '', dial))
      .filter(isValidPhone)
      .map((number) => number.slice(1))
  );

/** What instagram.com/… can open that is not somebody's profile. */
const NOT_PROFILES = new Set(['p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'direct']);
const handlesOf = (values: readonly string[]): string[] =>
  unique(values.map(normalizeInstagramHandle)).filter((handle) => isInstagramHandle(handle) && !NOT_PROFILES.has(handle));

interface AccountRow {
  _id: Types.ObjectId;
  profile?: { first_name?: string | null; last_name?: string | null } | null;
  auth?: { email?: string | null; phone?: { extension?: string | null; number?: string | null } | null } | null;
  communication?: { whatsapp?: { extension?: string | null; number?: string | null } | null } | null;
  profile_links?: { url?: string | null }[];
}

const ACCOUNT_FIELDS = 'profile.first_name profile.last_name auth.email auth.phone communication.whatsapp profile_links';
/** An account that is closed or suspended adds nothing to anybody. */
const OPEN = { 'metadata.status': 'ACTIVE', 'metadata.deleted_at': null };

const accountRecord = (user: AccountRow): ContactRecord => ({
  source: 'USER',
  id: user._id.toHexString(),
  name: [user.profile?.first_name, user.profile?.last_name].filter(Boolean).join(' '),
  emails: emailsOf([user.auth?.email]),
  // The WhatsApp number first: it is the one to write to. The other is the same person's too.
  numbers: unique([destinationFor(user), destinationFor({ auth: user.auth })]),
  handles: handlesOf(accountHandles(user.profile_links).INSTAGRAM ?? []),
});

/** The open accounts that hold any of these addresses or numbers, and these accounts themselves. */
export async function accountRecords({ emails, numbers }: Pick<ContactKeys, 'emails' | 'numbers'>, ids: readonly string[]): Promise<ContactRecord[]> {
  const read = (path: string) => (chunk: unknown[]) =>
    UserModel.find({ [path]: { $in: chunk }, ...OPEN })
      .select(ACCOUNT_FIELDS)
      .lean<AccountRow[]>()
      .exec();
  const byNumber = await duncitUserIds(numbers);
  const all = unique([...ids, ...[...byNumber.values()].map(String)]).map((id) => new Types.ObjectId(id));
  const rows = [...(await askInChunks(emails, read('auth.email'))), ...(await askInChunks(all, read('_id')))];
  return [...new Map(rows.map((row) => [row._id.toHexString(), row])).values()].map(accountRecord);
}

/** Worth keeping: it joins two ways of reaching somebody, or it is a handle to find somebody by. */
const says = ({ emails, numbers, handles }: ContactKeys): boolean => handles.length > 0 || (emails.length > 0 && numbers.length > 0);

type CrmLead = LeadRow & { _id: unknown } & Record<string, unknown>;
type Contact = NonNullable<LeadRow['contacts']>[number];

/** The contacts that are one person: each named contact, with the ones that name nobody, which are the business's own. */
function peopleIn(contacts: readonly Contact[]): Contact[][] {
  const nameless = contacts.filter((contact) => !contact.name?.trim());
  const named = contacts.filter((contact) => contact.name?.trim());
  return named.length > 0 ? named.map((contact) => [contact, ...nameless]) : [nameless];
}

async function leadRecords(type: CrmLeadEntityType, dial: string): Promise<ContactRecord[]> {
  // A union of five models; the read made here is the same on each.
  const model = LEAD_MODELS[type] as unknown as typeof LEAD_MODELS.VENUE_LEAD;
  const nameField = LEAD_NAME_FIELDS[type];
  const leads = await model.find({}).select(`${nameField} contacts instagram_link social_links profile_links handle primary_platform`).lean<CrmLead[]>();
  return leads.flatMap((lead) => {
    const handles = handlesOf(leadHandles(lead).INSTAGRAM ?? []);
    return peopleIn(lead.contacts ?? []).map(
      (contacts): ContactRecord => ({
        source: type,
        id: String(lead._id),
        name: nameOf(lead[nameField]),
        emails: emailsOf(contacts.map((contact) => contact.email)),
        numbers: numbersOf(
          contacts.flatMap((contact) => [contact.whatsapp_number, contact.mobile_number]),
          dial
        ),
        handles,
      })
    );
  });
}

async function marketingLeadRecords(dial: string): Promise<ContactRecord[]> {
  const leads = await MarketingLeadModel.find({}).select('name emails phones instagram_handle').lean();
  return leads.map((lead) => ({
    source: 'MARKETING_LEAD',
    id: String(lead._id),
    name: lead.name,
    emails: emailsOf(lead.emails),
    numbers: numbersOf(lead.phones, dial),
    handles: handlesOf([lead.instagram_handle]),
  }));
}

async function instagramLeadRecords(dial: string): Promise<ContactRecord[]> {
  const leads = await IgLeadModel.find({}).select('username name emails phones').lean();
  return leads.map((lead) => ({
    source: 'INSTAGRAM_LEAD',
    id: String(lead._id),
    name: lead.name || lead.username,
    emails: emailsOf(lead.emails),
    numbers: numbersOf(lead.phones, dial),
    handles: handlesOf([lead.username]),
  }));
}

/** Instagram chats where the person wrote an address or a number. One who asked us to stop is left alone. */
async function chatRecords(dial: string): Promise<ContactRecord[]> {
  const wrote = [{ 'contact_emails.0': { $exists: true } }, { 'contact_phones.0': { $exists: true } }];
  const chats = await SocialConversationModel.find({ platform: 'INSTAGRAM', opted_out: { $ne: true }, $or: wrote })
    .select('participant contact_emails contact_phones')
    .lean();
  return chats.map((chat) => ({
    source: 'INSTAGRAM_CHAT',
    id: String(chat._id),
    name: chat.participant.name || chat.participant.username,
    emails: emailsOf(chat.contact_emails),
    numbers: numbersOf(chat.contact_phones, dial),
    handles: handlesOf([chat.participant.username]),
  }));
}

/** Partners past the draft: what a half-filled form holds is nobody's word yet. */
const PARTNER = { status: { $in: ['SUBMITTED', 'APPROVED'] } };

async function hostRecords(dial: string): Promise<ContactRecord[]> {
  const hosts = await HostModel.find(PARTNER).select('full_name email phone').lean();
  return hosts.map((host) => ({
    source: 'HOST',
    id: String(host._id),
    name: nameOf(host.full_name),
    emails: emailsOf([host.email]),
    numbers: numbersOf([host.phone], dial),
    handles: [],
  }));
}

async function venueRecords(dial: string): Promise<ContactRecord[]> {
  const venues = await VenueModel.find(PARTNER).select('venue_name owner_email owner_phone').lean();
  return venues.map((venue) => ({
    source: 'VENUE',
    id: String(venue._id),
    name: nameOf(venue.venue_name),
    emails: emailsOf([venue.owner_email]),
    numbers: numbersOf([venue.owner_phone], dial),
    handles: [],
  }));
}

/** Every record but the accounts, which are asked for by what is looked up. */
export async function storedRecords(dial: string): Promise<ContactRecord[]> {
  const sets = await Promise.all([
    ...CRM_LEAD_ENTITY_TYPES.map((type) => leadRecords(type, dial)),
    marketingLeadRecords(dial),
    instagramLeadRecords(dial),
    chatRecords(dial),
    hostRecords(dial),
    venueRecords(dial),
  ]);
  return sets.flat().filter(says);
}
