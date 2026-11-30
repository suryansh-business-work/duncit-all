import type { Types } from 'mongoose';
import { EmailVerificationModel } from '@modules/crm/emailVerification/emailVerification.model';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { MailPreferenceModel } from '@modules/content/mailPreference/mailPreference.model';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import { probesFor, type LeadContactValues } from '@modules/crm/leadDuplicate/leadDuplicate.match';
import { cityAreaPoint, type GeoPoint } from '@modules/platform/location/location.geo';
import { logs } from '@observability/log';
import { phoneKey } from '../leads/marketingLead.keys';
import { EmailCampaignRecipientModel } from '../emailCampaignRecipient.model';
import { WaCampaignRecipientModel } from '../waCampaignRecipient.model';
import type { AudienceLeadType, Filter } from './crmAudience.types';

/**
 * The answers the filters need that are not on the lead itself: the last check
 * of every email, who opted out, what was logged, who a campaign reached and
 * which leads share a contact. Each is read once per evaluation.
 */

/** Reads one answer at most once, however many rules ask for it. */
export class LookupCache {
  private readonly answers = new Map<string, Promise<unknown>>();

  once<T>(key: string, read: () => Promise<T>): Promise<T> {
    const known = this.answers.get(key);
    // The key names the reader, so what it stored is what this caller reads.
    if (known) return known as Promise<T>;
    const answer = read();
    this.answers.set(key, answer);
    return answer;
  }
}

export interface EmailCheck {
  status: string;
  is_disposable: boolean;
  is_role_account: boolean;
}

/** The newest check of every address that was ever checked. */
export async function latestEmailChecks(): Promise<Map<string, EmailCheck>> {
  const rows = await EmailVerificationModel.aggregate<{ _id: string } & EmailCheck>([
    { $sort: { email: 1, created_at: -1 } },
    {
      $group: {
        _id: '$email',
        status: { $first: '$status' },
        is_disposable: { $first: '$is_disposable' },
        is_role_account: { $first: '$is_role_account' },
      },
    },
  ]).allowDiskUse(true);
  return new Map(rows.map(({ _id, ...check }) => [_id, check]));
}

/** Addresses that refused marketing email. */
export const emailsOptedOut = (): Promise<string[]> => MailPreferenceModel.distinct('email', { opted_out: 'marketing' }).exec();

/** Numbers that refused marketing WhatsApp: country code and number, digits only. */
export const whatsappOptOuts = (): Promise<string[]> => WaPreferenceModel.distinct('destination', { opted_out: 'marketing' }).exec();

/** The same numbers by their last ten digits, for one somebody typed. */
export async function phonesOptedOut(): Promise<Set<string>> {
  return new Set((await whatsappOptOuts()).map(phoneKey).filter(Boolean));
}

export const asText = (values: readonly unknown[]): string[] => values.filter((value): value is string => typeof value === 'string' && value !== '');

/** Every phone or WhatsApp number this kind of lead holds, exactly as typed. */
export async function leadNumbers(type: CrmLeadEntityType): Promise<string[]> {
  const model = LEAD_MODELS[type] as unknown as { distinct(field: string): Promise<unknown[]> };
  const [mobiles, whatsapps] = await Promise.all([model.distinct('contacts.mobile_number'), model.distinct('contacts.whatsapp_number')]);
  return [...new Set([...asText(mobiles), ...asText(whatsapps)])];
}

/** Where an admin Location is on the map, or null when it cannot be put there. */
export async function areaCentre(city: string, area?: string | null): Promise<GeoPoint | null> {
  try {
    return await cityAreaPoint(city, area?.trim() || null);
  } catch (error) {
    logs.server.warn('crmAudience', 'areaCentre', { error, city });
    return null;
  }
}

/** Leads of this kind with a logged call or email, from a moment on or ever. */
export async function leadsWithLog(
  type: CrmLeadEntityType,
  match: { type?: { $in: string[] }; direction?: 'INBOUND' },
  since?: Date
): Promise<Types.ObjectId[]> {
  const ids: unknown[] = await CommunicationLogModel.distinct('entity_id', {
    entity_type: type,
    ...match,
    ...(since ? { created_at: { $gte: since } } : {}),
  });
  return ids as Types.ObjectId[];
}

/** Sent from a moment on. A row an older send wrote says only when it was written. */
export const sentSince = (from: Date): Filter => ({ $or: [{ sent_at: { $gte: from } }, { sent_at: null, created_at: { $gte: from } }] });

/** Leads of this kind a campaign message was really sent to. */
export async function leadsReached(
  channel: 'EMAIL' | 'WHATSAPP',
  type: AudienceLeadType,
  match: Filter
): Promise<Types.ObjectId[]> {
  const filter = { lead_type: type, status: 'SENT', lead_id: { $ne: null }, ...match };
  const ids: unknown[] =
    channel === 'EMAIL'
      ? await EmailCampaignRecipientModel.distinct('lead_id', filter)
      : await WaCampaignRecipientModel.distinct('lead_id', filter);
  return ids as Types.ObjectId[];
}

type ContactLead = LeadContactValues & { _id: Types.ObjectId };

/**
 * Every lead that shares a phone, an email or a website with another lead of
 * any kind — the CRM's own duplicate rule, over the whole CRM at once.
 */
export async function duplicateLeadIds(): Promise<Types.ObjectId[]> {
  const perKind = await Promise.all(
    Object.values(LEAD_MODELS).map((model) =>
      (model as unknown as { find(f: object, p: object): { lean(): Promise<ContactLead[]> } })
        .find({}, { website: 1, 'contacts.mobile_number': 1, 'contacts.email': 1 })
        .lean()
    )
  );
  const holders = new Map<string, Types.ObjectId[]>();
  for (const lead of perKind.flat()) {
    for (const probe of probesFor(lead)) {
      const key = `${probe.field}:${probe.key}`;
      const held = holders.get(key);
      if (held) held.push(lead._id);
      else holders.set(key, [lead._id]);
    }
  }
  const shared = new Map<string, Types.ObjectId>();
  for (const ids of holders.values()) {
    if (ids.length > 1) for (const id of ids) shared.set(id.toHexString(), id);
  }
  return [...shared.values()];
}
