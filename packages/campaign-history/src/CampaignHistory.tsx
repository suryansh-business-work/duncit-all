import { useState } from 'react';
import type { CampaignChannel } from '@duncit/utils';
import { CampaignHistoryView } from './CampaignHistoryView';
import { CampaignRowStory } from './CampaignRowStory';
import type { CampaignHistorySource } from './source';
import { useCampaignHistory } from './useCampaignHistory';

/** Every campaign one person was part of, for whoever `source` says: an account, or a CRM lead. */
export function CampaignHistory({ source }: Readonly<{ source: CampaignHistorySource }>) {
  const [channel, setChannel] = useState<CampaignChannel | null>(null);
  const history = useCampaignHistory(source, channel);
  return <CampaignHistoryView {...history} channel={channel} onChannel={setChannel} renderStory={(row) => <CampaignRowStory source={source} row={row} />} />;
}
