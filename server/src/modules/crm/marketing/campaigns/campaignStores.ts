import { GraphQLError } from 'graphql';
import { appStore } from './app/app.store';
import type { CampaignChannel } from './campaign.types';
import type { CampaignStore } from './campaignStore';
import { emailStore } from './email/email.store';
import { socialStore } from './social/social.store';
import { whatsappStore } from './whatsapp/whatsapp.store';

/** Every channel's store. A channel is added here and nowhere else. */
const STORES: readonly CampaignStore[] = [emailStore, whatsappStore, appStore, socialStore];

const BY_CHANNEL: ReadonlyMap<CampaignChannel, CampaignStore> = new Map(
  STORES.flatMap((store) => store.channels.map((channel): [CampaignChannel, CampaignStore] => [channel, store]))
);

export function storeOf(channel: CampaignChannel): CampaignStore {
  const store = BY_CHANNEL.get(channel);
  if (!store) throw new GraphQLError('That kind of campaign is not available', { extensions: { code: 'BAD_USER_INPUT' } });
  return store;
}

/** The channels that exist, of the ones asked for. */
export const availableChannels = (asked: readonly CampaignChannel[]): CampaignChannel[] => asked.filter((channel) => BY_CHANNEL.has(channel));

export const allStores = (): readonly CampaignStore[] => STORES;
