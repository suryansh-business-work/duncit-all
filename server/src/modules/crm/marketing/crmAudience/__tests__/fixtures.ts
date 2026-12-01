import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { EcommLeadModel, HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { CommunityLeadModel, CreatorLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { EmailCampaignRecipientModel } from '../../emailCampaignRecipient.model';
import { crmAudienceService } from '../crmAudience.service';
import type { DefinitionInput } from '../crmAudience.validate';
import type { AudienceLeadType, CrmAudienceRule, RuleMatch } from '../crmAudience.types';

/** Leads, accounts and audience definitions for the CRM audience suites. */

type Over = Record<string, unknown>;

export const contact = (over: { name?: string; email?: string; mobile_number?: string; whatsapp_number?: string } = {}) => ({ name: 'Asha Rao', ...over });

export const venue = (venue_name: string, over: Over = {}) => VenueLeadModel.create({ venue_name, city: 'Pune', full_address: '1 Main Road', ...over });
export const host = (host_name: string, over: Over = {}) => HostLeadModel.create({ host_name, city: 'Pune', ...over });
export const seller = (seller_name: string, over: Over = {}) => EcommLeadModel.create({ seller_name, city: 'Pune', ...over });
export const creator = (creator_name: string, over: Over = {}) => CreatorLeadModel.create({ creator_name, city: 'Pune', ...over });
export const community = (community_name: string, over: Over = {}) => CommunityLeadModel.create({ community_name, city: 'Pune', ...over });

/** A WhatsApp lead of CRM › User Leads, named unless it says otherwise. */
export const waLead = (phone: string, over: Over = {}) => WaUserLeadModel.create({ phone, name: `Wa ${phone.slice(-4)}`, ...over });

/** A WhatsApp lead exactly as it is stored: one from before most of its fields existed, or of another account. */
export async function storedWaLead(phone: string, over: Over = {}) {
  const _id = new Types.ObjectId();
  await WaUserLeadModel.collection.insertOne({ _id, connection_key: 'default', phone, name: `Old ${phone.slice(-4)}`, imported_at: new Date(), ...over } as never);
  return _id;
}

/** One campaign email a lead was sent, as its row is stored. */
export const campaignEmail = (lead_type: AudienceLeadType, lead_id: Types.ObjectId, over: Over = {}) =>
  EmailCampaignRecipientModel.create({
    campaign_id: 'c1',
    key: new Types.ObjectId().toHexString(),
    slot: lead_id.toHexString(),
    email: `${lead_id.toHexString()}@x.com`,
    person_type: lead_type,
    person_id: lead_id,
    lead_type,
    lead_id,
    status: 'SENT',
    ...over,
  });

/** Change a stored lead exactly — dates and legacy shapes the schema would not let in. */
export const rewrite = (type: CrmLeadEntityType, id: unknown, set: Over) =>
  LEAD_MODELS[type].collection.updateOne({ _id: new Types.ObjectId(String(id)) }, { $set: set });

/** An account as it is stored: what matches a lead is its email and phone, as typed. */
export async function account(over: { email?: string; phone?: string; platforms?: string[]; lastAt?: Date; deleted?: boolean } = {}) {
  const _id = new Types.ObjectId();
  const activity = over.platforms || over.lastAt ? { activity: { last_at: over.lastAt ?? null, platforms: over.platforms ?? [] } } : {};
  await UserModel.collection.insertOne({
    _id,
    auth: {
      ...(over.email ? { email: over.email } : {}),
      ...(over.phone ? { phone: { extension: '+91', number: over.phone } } : {}),
    },
    profile: { first_name: 'Member' },
    metadata: { status: 'ACTIVE', role_keys: ['USER'], deleted_at: over.deleted ? new Date() : null },
    ...activity,
  } as never);
  return _id;
}

export const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

export const rule = (field: string, op: string, rest: Partial<CrmAudienceRule> = {}): CrmAudienceRule => ({ field, op, ...rest });
export const yes = (field: string) => rule(field, 'is_true');
export const no = (field: string) => rule(field, 'is_false');
export const isIn = (field: string, ...values: string[]) => rule(field, 'in', { values });
export const notIn = (field: string, ...values: string[]) => rule(field, 'not_in', { values });

/** The CRM's own five. */
export const ALL_TYPES: CrmLeadEntityType[] = ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD'];
export const EVERY_TYPE: AudienceLeadType[] = [...ALL_TYPES, 'WA_USER_LEAD'];

/** A definition of one group of filters. */
export const define = (lead_types: AudienceLeadType[], rules: CrmAudienceRule[] = [], match: RuleMatch = 'ALL'): DefinitionInput => ({
  lead_types,
  groups: rules.length > 0 ? [{ match, rules }] : [],
});

/** The names a definition holds right now, sorted. */
export async function holds(definition: DefinitionInput): Promise<string[]> {
  const { rows } = await crmAudienceService.previewTable(definition, true, { page_size: 100, sort_by: 'name', sort_dir: 'asc' });
  return rows.map((row) => row.name);
}
