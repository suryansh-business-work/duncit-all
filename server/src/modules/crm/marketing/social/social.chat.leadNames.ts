import type { Types } from 'mongoose';
import { leadPageUrl } from '@modules/crm/crm/leadLinks';
import { LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import type { LeadRow } from './social.chat.match';
import type { SocialConversationDoc } from './social.conversation.model';
import type { SocialChatLeadType, SocialPlatform } from './social.types';

/** The leads chats are mapped to, as a chat shows them: the lead's name and picture, and the person's own page on the network. */

export const isCrmLead = (type: SocialChatLeadType): type is CrmLeadEntityType => type !== 'WA_LEAD';

/** What is done to the five lead models here; their own signatures differ only in their document type. */
interface LeadModel {
  findById(id: string): { select(fields: string): { lean(): Promise<(LeadRow & Record<string, unknown>) | null> } };
  find(filter: Record<string, unknown>): { select(fields: string): { lean(): Promise<(Record<string, unknown> & { _id: unknown })[]> } };
  updateOne(filter: Record<string, unknown>, update: Record<string, unknown>): Promise<{ modifiedCount: number }>;
}
export const leadModel = (type: CrmLeadEntityType): LeadModel => LEAD_MODELS[type] as unknown as LeadModel;

export interface WaRow {
  _id: Types.ObjectId;
  phone: string;
  name?: string;
  push_name?: string;
}

const WA_MOST = 100;

/** WhatsApp leads, the newest first. */
export const waLeads = (filter: Record<string, unknown>, limit = WA_MOST): Promise<WaRow[]> =>
  WaUserLeadModel.find(filter).select('phone name push_name').sort({ imported_at: -1 }).limit(limit).lean<WaRow[]>().exec();

/** The last digits of a number: enough to tell two people apart, not enough to call one. */
export const phoneTail = (phone: string): string => `…${phone.slice(-4)}`;
export const waName = (lead: WaRow): string => lead.name || lead.push_name || phoneTail(lead.phone);

/** The lead's page in this environment's CRM portal. */
export const leadUrl = (type: SocialChatLeadType, id: string): string | null => (isCrmLead(type) ? leadPageUrl(type, id) : consoleUrl('crm', `/user-leads/${id}`));

/** The person's own page on the network; '' where the network gave no username (Messenger). */
export function profileUrl(platform: SocialPlatform, username: string): string {
  if (!username) return '';
  if (platform === 'INSTAGRAM') return `https://www.instagram.com/${encodeURIComponent(username)}/`;
  return platform === 'X' ? `https://x.com/${encodeURIComponent(username)}` : '';
}

export interface MappedLead {
  name: string;
  image_url: string;
}

async function crmNames(type: CrmLeadEntityType, ids: readonly string[]): Promise<[string, MappedLead][]> {
  const nameField = LEAD_NAME_FIELDS[type];
  const rows = await leadModel(type).find({ _id: { $in: ids } }).select(`${nameField} profile_photo_url logo_url`).lean();
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  return rows.map((row) => [`${type}:${String(row._id)}`, { name: text(row[nameField]), image_url: text(row.profile_photo_url) || text(row.logo_url) }]);
}

async function waNames(ids: readonly string[]): Promise<[string, MappedLead][]> {
  return (await waLeads({ _id: { $in: ids } })).map((row) => [`WA_LEAD:${String(row._id)}`, { name: waName(row), image_url: '' }]);
}

/** The leads these chats are mapped to, by `type:id`; one query a kind. A lead that is gone is not in it. */
export async function mappedLeads(chats: readonly Pick<SocialConversationDoc, 'lead_map'>[]): Promise<Map<string, MappedLead>> {
  const ids = new Map<SocialChatLeadType, Set<string>>();
  for (const { lead_map: map } of chats) {
    if (map) ids.set(map.type, (ids.get(map.type) ?? new Set<string>()).add(String(map.id)));
  }
  const found = await Promise.all([...ids].map(([type, of]) => (isCrmLead(type) ? crmNames(type, [...of]) : waNames([...of]))));
  return new Map(found.flat());
}
