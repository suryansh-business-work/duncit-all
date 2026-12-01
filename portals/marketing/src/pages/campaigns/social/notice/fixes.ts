import type { SocialCampaignFix, SocialCampaignInsights, SocialMetricGap } from '../queries';

/** Where something is put right: the connected accounts, the app's keys, or the network's own console, step by step. */
export type Place = 'ACCOUNTS' | 'KEYS' | 'GUIDE';

/** What somebody here can do something about. The rest comes by itself, or never. */
const PLACES: Readonly<Partial<Record<SocialMetricGap, readonly Place[]>>> = {
  RECONNECT: ['ACCOUNTS'],
  NO_ACCOUNT: ['ACCOUNTS'],
  DISCONNECTED: ['ACCOUNTS'],
  MISSING_PERMISSION: ['GUIDE', 'ACCOUNTS'],
  API_NOT_ENABLED: ['GUIDE'],
  ACCESS_LEVEL: ['GUIDE'],
  NOT_CONFIGURED: ['KEYS', 'GUIDE'],
  API_VERSION: ['KEYS'],
};

export const placesOf = (gap: SocialMetricGap): readonly Place[] => PLACES[gap] ?? [];

/** Every place any of it is put right. */
export const allPlaces = (fixes: readonly SocialCampaignFix[]): ReadonlySet<Place> => new Set(fixes.flatMap(({ gap }) => placesOf(gap)));

type Measured = Pick<SocialCampaignInsights, 'posts' | 'accounts'>;

/** What the network was found to lack, and what a campaign's own figures lack, each thing once with the accounts it is about. */
export function fixesOf(missing: readonly SocialCampaignFix[], { posts, accounts }: Measured): SocialCampaignFix[] {
  const fixes = new Map(missing.map((fix) => [fix.gap, fix]));
  const read = [...posts.map(({ account_name, figures }) => ({ name: account_name, figures })), ...accounts];
  for (const { name, figures } of read) {
    for (const { gap, why } of figures) {
      if (!gap || placesOf(gap).length === 0) continue;
      const names = [...(fixes.get(gap)?.accounts ?? []), name].filter(Boolean);
      fixes.set(gap, { gap, why, accounts: [...new Set(names)] });
    }
  }
  return [...fixes.values()];
}
