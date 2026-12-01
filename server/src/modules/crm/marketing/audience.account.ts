import type { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { splitPhone } from '@modules/crm/whatsapp/whatsapp.country';
import type { TableFilterInput } from '@utils/table-query';
import { campaignTouchIds, type CampaignTouch } from './audience.campaigns';
import { emailsOptedOut, whatsappOptOuts } from './crmAudience/crmAudience.lookups';
import { DATED, FILLED, LIMITS, anyOf, daysAgo, not, type Filter } from './crmAudience/crmAudience.types';
import { phoneKey } from './leads/marketingLead.keys';
import { destinationFor } from './waCampaign.recipients';

/**
 * What an account can be asked besides its own plain fields: how it can be
 * reached, what it refused, when it was last used, which partner it is and what
 * campaigns did with it. Each filter is one fragment of the account query, or
 * undefined when it asks nothing this can answer.
 */
export type Condition = (f: TableFilterInput) => Filter | undefined | Promise<Filter | undefined>;

function yesNo(f: TableFilterInput, yes: Filter): Filter | undefined {
  if (f.op === 'is_true') return yes;
  return f.op === 'is_false' ? not(yes) : undefined;
}

/** A whole number of days the filters go back, or null. */
function wholeDays(raw?: string | null): number | null {
  const days = Number(raw);
  return Number.isInteger(days) && days >= 1 && days <= LIMITS.days ? days : null;
}

/**
 * How long ago, in the table's own words: at most N days (lte), at least N days
 * or never (gte), ever (is_true), never (is_false). `happened` is the fragment
 * for the last so many days, or with null for ever.
 */
async function howLongAgo(f: TableFilterInput, happened: (days: number | null) => Filter | Promise<Filter>): Promise<Filter | undefined> {
  if (f.op === 'is_true' || f.op === 'is_false') return yesNo(f, await happened(null));
  const days = wholeDays(f.value);
  if (days === null || (f.op !== 'lte' && f.op !== 'gte')) return undefined;
  const lately = await happened(days);
  return f.op === 'lte' ? lately : not(lately);
}

/** A number somebody refused WhatsApp on, in each way an account may hold it: whole, or without its country. */
function asStored(destination: string): string[] {
  const local = splitPhone(destination)?.number;
  return [destination, phoneKey(destination), ...(local ? [local, `0${local}`] : [])].filter(Boolean);
}

/** The accounts a marketing WhatsApp would be refused for: the number it would go to is one that opted out. */
async function whatsappOptedOutIds(): Promise<Types.ObjectId[]> {
  const refused = await whatsappOptOuts();
  if (refused.length === 0) return [];
  const numbers = refused.flatMap(asStored);
  const holders = await UserModel.find({ $or: [{ 'communication.whatsapp.number': { $in: numbers } }, { 'auth.phone.number': { $in: numbers } }] })
    .select('communication.whatsapp auth.phone')
    .lean<{ _id: Types.ObjectId }[]>();
  // The same number the send works out, so the list and the send never disagree.
  const out = new Set(refused);
  return holders.filter((user) => out.has(destinationFor(user))).map((user) => user._id);
}

const HAS_PHONE: Filter = { 'auth.phone.number': FILLED };

const holds =
  (role: 'HOST' | 'VENUE_OWNER' | 'ECOMM_MANAGER'): Condition =>
  (f) =>
    yesNo(f, { 'metadata.role_keys': role });

const touched =
  (kind: CampaignTouch): Condition =>
  (f) =>
    howLongAgo(f, async (days) => ({ _id: { $in: await campaignTouchIds(kind, days) } }));

export const ACCOUNT_CONDITIONS: Readonly<Record<string, Condition>> = {
  has_email: (f) => yesNo(f, { 'auth.email': FILLED }),
  has_phone: (f) => yesNo(f, HAS_PHONE),
  // A message goes to the WhatsApp number, or else to the login phone.
  has_whatsapp_number: (f) => yesNo(f, anyOf([{ 'communication.whatsapp.number': FILLED }, HAS_PHONE])),
  email_opted_out: async (f) => yesNo(f, { 'auth.email': { $in: await emailsOptedOut() } }),
  whatsapp_opted_out: async (f) => yesNo(f, { _id: { $in: await whatsappOptedOutIds() } }),
  last_active: (f) => howLongAgo(f, (days) => ({ 'activity.last_at': days === null ? DATED : { $gte: daysAgo(days) } })),
  is_host: holds('HOST'),
  is_venue_owner: holds('VENUE_OWNER'),
  is_ecomm_partner: holds('ECOMM_MANAGER'),
  campaign_received: touched('RECEIVED'),
  campaign_opened: touched('OPENED'),
  campaign_clicked: touched('CLICKED'),
};
