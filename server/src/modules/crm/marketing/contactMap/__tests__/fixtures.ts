import { Types } from 'mongoose';
import { HostModel } from '@modules/venues/host/host.model';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { audienceListService } from '../../audienceList.service';
import { listPeople, peopleOf, type CampaignPerson } from '../../campaigns/campaignPeople';
import type { AudienceLeadType } from '../../crmAudience/crmAudience.types';
import { IgLeadModel } from '../../igLeads/igLead.model';
import { MarketingLeadModel } from '../../leads/marketingLead.model';
import { SocialConversationModel } from '../../social/social.conversation.model';
import { findContacts } from '../contactMap.service';
import type { FoundContact } from '../contactMap.types';

/** Records of every place the contact mapping looks, and what it finds for a list. */

type Over = Record<string, unknown>;

interface Account {
  email?: string;
  phone?: string;
  whatsapp?: string;
  instagram?: string;
  status?: string;
  deleted?: boolean;
  name?: string;
}

/** An account exactly as it is stored. */
export async function account({ email, phone, whatsapp, instagram, status = 'ACTIVE', deleted, name = 'Member' }: Account = {}) {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({
    _id,
    auth: { ...(email ? { email } : {}), ...(phone ? { phone: { extension: '+91', number: phone } } : {}) },
    ...(whatsapp ? { communication: { whatsapp: { extension: '+91', number: whatsapp } } } : {}),
    ...(instagram ? { profile_links: [{ label: 'Instagram', url: `https://instagram.com/${instagram}` }] } : {}),
    profile: { first_name: name },
    metadata: { status, role_keys: ['USER'], deleted_at: deleted ? new Date() : null },
  } as never);
  return _id;
}

export const marketingLead = (over: Over) => MarketingLeadModel.create({ name: 'Marketing Mia', source: 'MANUAL', ...over });
export const instagramLead = (username: string, over: Over = {}) => IgLeadModel.create({ username, ...over });

let chats = 0;
export const chat = (username: string, over: Over = {}) => {
  chats += 1;
  return SocialConversationModel.create({ account_id: 'a1', platform: 'INSTAGRAM', participant: { external_id: `p${chats}`, username, name: '' }, ...over });
};

/** Partners as they are stored: what else their forms ask for is not read here. */
export async function host(over: Over) {
  const _id = new Types.ObjectId();
  await HostModel.collection.insertOne({ _id, user_id: new Types.ObjectId(), full_name: 'Host Hari', status: 'APPROVED', ...over } as never);
  return _id;
}
export async function venue(over: Over) {
  const _id = new Types.ObjectId();
  await VenueModel.collection.insertOne({ _id, owner_user_id: new Types.ObjectId(), venue_name: 'Venue Vista', status: 'APPROVED', ...over } as never);
  return _id;
}

/** A saved CRM list of everybody of these kinds. */
export const leadList = async (...lead_types: AudienceLeadType[]): Promise<string> =>
  (await audienceListService.createCrm({ name: 'Leads', owner: 'Asha', definition: { lead_types } })).id;

/** A saved list of the accounts in a city, or of everybody. */
export const accountList = async (): Promise<string> => (await audienceListService.create({ name: 'Everyone', owner: 'Asha', filters: [] })).id;

/** What is found for the one person of a list, by kind. */
export async function foundFor(listId: string, name?: string): Promise<Partial<Record<FoundContact['found'], FoundContact>>> {
  const people = (await listPeople(listId)).filter((person) => !name || person.name === name);
  const [found] = (await findContacts(people)).values();
  return Object.fromEntries((found ?? []).map((one) => [one.found, one]));
}

/** The people a campaign to a list is made of. */
export const campaignPeople = (listId: string): Promise<CampaignPerson[]> => peopleOf({ kind: 'LIST', list_id: listId });
