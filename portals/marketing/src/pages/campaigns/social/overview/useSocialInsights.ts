import { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import type { CampaignChannel } from '../../channels';
import { SOCIAL_CAMPAIGN_INSIGHTS, type SocialCampaignInsights } from '../queries';

/** While the network is being asked, its answer is looked for this often. */
const POLL_MS = 5_000;

/** Everything the network, the links and the accounts say of a campaign of posts. */
export function useSocialInsights(channel: CampaignChannel, id: string) {
  const [reading, setReading] = useState(false);
  const { data, loading, error } = useQuery<{ socialCampaignInsights: SocialCampaignInsights }>(SOCIAL_CAMPAIGN_INSIGHTS, {
    variables: { channel, id },
    fetchPolicy: 'cache-and-network',
    pollInterval: reading ? POLL_MS : 0,
  });
  const insights = data?.socialCampaignInsights;
  const going = Boolean(insights?.reading);
  useEffect(() => setReading(going), [going]);

  return { insights, loading: loading && !data, error: data ? undefined : error };
}
