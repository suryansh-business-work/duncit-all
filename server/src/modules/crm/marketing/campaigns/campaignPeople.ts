import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { NewsletterSubscriberModel } from '@modules/crm/newsletter/newsletter.model';
import { defaultDialCode, toE164 } from '@modules/crm/call/phone';
import { duncitUserIds } from '@modules/crm/whatsapp/whatsapp.users';
import { inSequence } from '@utils/in-sequence';
import { isWhatsappDestination } from '@utils/phone';
import { audienceListService } from '../audienceList.service';
import { withFoundContacts } from '../contactMap/contactMap.people';
import type { FoundContact } from '../contactMap/contactMap.types';
import type { AudienceLead } from '../crmAudience/crmAudience.query';
import { leadNumber } from '../crmAudience/crmAudience.contact';
import { destinationFor, manualUsers, type ManualContact } from '../waCampaign.recipients';
import { assertListSendable } from './campaignAudience';
import type { CampaignAudienceKind, CampaignPersonType } from './campaign.types';
import { askInChunks } from './reach/reach.types';

/**
 * Who an audience holds, as people a campaign can write to: accounts, newsletter
 * addresses, typed numbers and leads of every kind, all in one shape. What each
 * channel can do with them is campaignReach.ts.
 */

export interface PersonEmail {
  address: string;
  /** Whose address it is, when the lead's contact says. */
  name: string;
  /** Set when it is not on their own record: where the contact mapping found it. */
  found?: FoundContact;
}

export interface CampaignPerson {
  type: CampaignPersonType;
  id: Types.ObjectId | null;
  name: string;
  first_name: string;
  last_name: string;
  city: string;
  state: string;
  area: string;
  /** In the order they are tried. */
  emails: PersonEmail[];
  /** What WhatsApp is given: country code and number, digits only. '' when there is none it can use. */
  whatsapp: string;
  /** Who answers that number, when the lead's contact says. */
  whatsapp_name: string;
  /** Set when the number is not on their own record: where the contact mapping found it. */
  whatsapp_found?: FoundContact;
  /** Some number is stored, whether or not it can be dialled. */
  has_number: boolean;
  /** An account that is open; always true for anybody who is not an account. */
  active: boolean;
  /** The devices an account was used on. */
  platforms: string[];
  /** A WhatsApp lead's own flags. */
  consent: NonNullable<AudienceLead['consent']> | null;
}

/** Somebody who is a Duncit account. */
export interface AccountPerson extends CampaignPerson {
  id: Types.ObjectId;
}

export interface CampaignAudience {
  kind: CampaignAudienceKind;
  list_id?: string | null;
  exclude_list_ids?: readonly string[] | null;
  /** PEOPLE: the accounts picked one by one. */
  people?: readonly string[] | null;
  /** NUMBERS: typed in, which may belong to nobody. */
  numbers?: readonly ManualContact[] | null;
}

interface AccountRow {
  _id: Types.ObjectId;
  profile?: { first_name?: string | null; last_name?: string | null; city?: string | null; state?: string | null } | null;
  auth?: { email?: string | null; phone?: { extension?: string | null; number?: string | null } | null } | null;
  communication?: { whatsapp?: { extension?: string | null; number?: string | null } | null } | null;
  metadata?: { status?: string | null; deleted_at?: Date | null } | null;
  activity?: { platforms?: string[] | null } | null;
}

/** What a campaign reads of an account: nothing it does not write to or fill in. */
const ACCOUNT_FIELDS =
  'profile.first_name profile.last_name profile.city profile.state auth.email auth.phone communication.whatsapp metadata.status metadata.deleted_at activity.platforms';

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const lower = (value: unknown): string => text(value).toLowerCase();
const digits = (value: string): string => value.replaceAll(/\D/g, '');

const NOBODY = { name: '', first_name: '', last_name: '', city: '', state: '', area: '', emails: [], whatsapp: '', whatsapp_name: '', has_number: false, active: true, platforms: [], consent: null };

/** "Asha Rao Iyer" as a first name and the rest. */
function splitName(name: string): { first_name: string; last_name: string } {
  const [first_name, ...rest] = text(name).split(/\s+/);
  return { first_name, last_name: rest.join(' ') };
}

function fromAccount(user: AccountRow): AccountPerson {
  const first_name = text(user.profile?.first_name);
  const last_name = text(user.profile?.last_name);
  const email = lower(user.auth?.email);
  const name = [first_name, last_name].filter(Boolean).join(' ');
  return {
    ...NOBODY,
    type: 'USER',
    id: user._id,
    name,
    first_name,
    last_name,
    city: text(user.profile?.city),
    state: text(user.profile?.state),
    emails: email ? [{ address: email, name }] : [],
    whatsapp: destinationFor(user),
    whatsapp_name: name,
    has_number: Boolean(text(user.communication?.whatsapp?.number) || text(user.auth?.phone?.number)),
    active: user.metadata?.status === 'ACTIVE' && !user.metadata?.deleted_at,
    platforms: user.activity?.platforms ?? [],
  };
}

function fromLead(lead: AudienceLead, dial: string): CampaignPerson {
  const contacts = lead.contacts ?? [];
  const found = leadNumber(contacts);
  const number = found ? digits(toE164(found.number, dial)) : '';
  const name = text(lead.name);
  const emails = contacts.map((contact) => ({ address: lower(contact?.email), name: text(contact?.name) })).filter((one) => one.address);
  return {
    ...NOBODY,
    type: lead.lead_type,
    id: lead._id,
    name,
    ...splitName(found?.name || emails[0]?.name || name),
    city: text(lead.city),
    state: text(lead.state),
    area: text(lead.area),
    emails,
    whatsapp: isWhatsappDestination(number) ? number : '',
    whatsapp_name: found?.name || name,
    has_number: found !== null,
    consent: lead.consent ?? null,
  };
}

const fromSubscriber = (row: { _id: Types.ObjectId; email: string }): CampaignPerson => ({
  ...NOBODY,
  type: 'SUBSCRIBER',
  id: row._id,
  emails: [{ address: lower(row.email), name: '' }],
});

function fromNumbers(numbers: readonly ManualContact[]): CampaignPerson[] {
  return manualUsers(numbers).map((user, index) => {
    const name = text(numbers[index].name);
    return { ...NOBODY, type: 'CONTACT', id: null, name, ...splitName(name), whatsapp: destinationFor(user), whatsapp_name: name, has_number: true };
  });
}

async function accounts(filter: Record<string, unknown>): Promise<AccountPerson[]> {
  const rows = await UserModel.find(filter).select(ACCOUNT_FIELDS).lean<AccountRow[]>();
  return rows.map(fromAccount);
}

export const leadsAsPeople = async (leads: readonly AudienceLead[]): Promise<CampaignPerson[]> => {
  const dial = await defaultDialCode();
  return leads.map((lead) => fromLead(lead, dial));
};

/** Whoever a saved list holds, with what their own record says and nothing the mapping adds. */
export async function listPeople(listId: string): Promise<CampaignPerson[]> {
  const kind = await audienceListService.kindOf(listId);
  if (!kind) throw new GraphQLError('Audience list not found', { extensions: { code: 'NOT_FOUND' } });
  if (kind === 'CRM') return leadsAsPeople(await audienceListService.leads(listId));
  return accounts({ _id: { $in: await audienceListService.memberIds(listId) } });
}

/** Accounts by id, as a retry or a person's own page reads them again. */
export const accountsByIds = (ids: readonly unknown[]): Promise<AccountPerson[]> => accounts({ _id: { $in: ids } });

/** Everybody an audience holds, with what their own record says. */
async function recordsOf(audience: CampaignAudience): Promise<CampaignPerson[]> {
  switch (audience.kind) {
    case 'LIST':
      await assertListSendable(audience.list_id);
      return listPeople(audience.list_id ?? '');
    case 'ALL_USERS':
      return accounts({ 'metadata.status': 'ACTIVE', 'metadata.deleted_at': null });
    case 'SUBSCRIBERS': {
      const rows = await NewsletterSubscriberModel.find({ unsubscribed_at: null }).select('email').lean<{ _id: Types.ObjectId; email: string }[]>();
      return rows.map(fromSubscriber);
    }
    case 'PEOPLE':
      return accountsByIds((audience.people ?? []).filter((id) => Types.ObjectId.isValid(id)));
    case 'NUMBERS':
      return fromNumbers(audience.numbers ?? []);
    default:
      return [];
  }
}

/**
 * Everybody an audience holds right now, with the address or number they lack
 * when another record of theirs has it. Whether each can be reached is the
 * channel's to say.
 */
export const peopleOf = async (audience: CampaignAudience): Promise<CampaignPerson[]> => withFoundContacts(await recordsOf(audience));

/** Everything that says two records are the same person: the record, its addresses and its number. */
const identities = (person: CampaignPerson): string[] => [
  ...(person.id ? [`${person.type}:${person.id.toHexString()}`] : []),
  ...person.emails.map((email) => `e:${email.address}`),
  ...(person.whatsapp ? [`w:${person.whatsapp}`] : []),
];

export type IsExcluded = (person: CampaignPerson) => boolean;

/** Whether somebody is in one of the lists a campaign leaves out — as themselves, or by address or number. */
export async function exclusionOf(listIds: readonly string[] | null | undefined): Promise<IsExcluded> {
  if (!listIds?.length) return () => false;
  const left = new Set<string>();
  await inSequence(listIds, async (id) => {
    for (const person of await withFoundContacts(await listPeople(id))) for (const identity of identities(person)) left.add(identity);
  });
  return (person) => identities(person).some((identity) => left.has(identity));
}

const isAccount = (person: CampaignPerson): person is AccountPerson => person.type === 'USER';

/**
 * The Duncit account behind each person: their own, or the one that holds a
 * lead's address, or else its number. Somebody with no account is not in it.
 */
export async function accountsBehind(people: readonly CampaignPerson[]): Promise<Map<CampaignPerson, AccountPerson>> {
  const others = people.filter((person) => !isAccount(person));
  const emails = [...new Set(others.flatMap((person) => person.emails.map((email) => email.address)))];
  const holders = await askInChunks(emails, (chunk) => accounts({ 'auth.email': { $in: chunk }, 'metadata.deleted_at': null }));
  const byEmail = new Map(holders.flatMap((account) => account.emails.map((email): [string, AccountPerson] => [email.address, account])));

  const found = new Map<CampaignPerson, AccountPerson>();
  for (const person of people) {
    const account = isAccount(person) ? person : person.emails.map((email) => byEmail.get(email.address)).find(Boolean);
    if (account) found.set(person, account);
  }
  const left = others.filter((person) => !found.has(person) && person.whatsapp);
  const idByNumber = await duncitUserIds(left.map((person) => person.whatsapp));
  const numbered = await accountsByIds([...new Set(idByNumber.values())]);
  const byId = new Map(numbered.map((account) => [String(account.id), account]));
  for (const person of left) {
    const account = byId.get(String(idByNumber.get(person.whatsapp)));
    if (account) found.set(person, account);
  }
  return found;
}
