import { MailPreferenceEventModel } from '@modules/content/mailPreference/mailPreference.model';
import { askInChunks } from '@modules/crm/marketing/campaigns/reach/reach.types';
import { WaPreferenceEventModel } from '@modules/platform/whatsapp/waPreference.model';

/** The channels where a yes belongs to an address or a number, account or not. */
export const CONSENT_CHANNELS = ['EMAIL', 'WHATSAPP'] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

/** Each channel's log, the field that names who answered, and how an address is filed there. */
export const CONSENT_LOG = {
  EMAIL: { model: MailPreferenceEventModel, field: 'email', filed: (address: string) => address.trim().toLowerCase() },
  WHATSAPP: { model: WaPreferenceEventModel, field: 'destination', filed: (address: string) => address },
} as const;

/**
 * Which of these have said yes to marketing and not taken it back: the last
 * answer on record is the only one that counts, and no answer is not a yes.
 */
export async function agreedAddresses(channel: ConsentChannel, addresses: readonly string[]): Promise<ReadonlySet<string>> {
  const { model, field, filed } = CONSENT_LOG[channel];
  const rows = await askInChunks(addresses.map(filed), (chunk) =>
    model
      .aggregate<{ _id: string }>([
        { $match: { [field]: { $in: chunk }, category: 'marketing' } },
        { $sort: { [field]: 1, created_at: -1, _id: -1 } },
        { $group: { _id: `$${field}`, enabled: { $first: '$enabled' } } },
        { $match: { enabled: true } },
      ])
      .exec()
  );
  const yes = new Set(rows.map((row) => row._id));
  return new Set(addresses.filter((address) => yes.has(filed(address))));
}
