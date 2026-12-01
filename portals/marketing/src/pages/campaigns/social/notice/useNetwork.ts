import { useQuery } from '@apollo/client/react';
import type { CampaignChannel } from '../../channels';
import { SOCIAL_CAMPAIGN_NETWORKS, type SocialCampaignNetwork } from '../queries';

/** A network as it stands now: its app, its accounts, and what is missing of either. */
export function useNetwork(channel: CampaignChannel) {
  const { data, error } = useQuery<{ socialCampaignNetworks: SocialCampaignNetwork[] }>(SOCIAL_CAMPAIGN_NETWORKS, { fetchPolicy: 'cache-and-network' });
  return { network: data?.socialCampaignNetworks.find((network) => network.channel === channel), error: data ? undefined : error };
}
