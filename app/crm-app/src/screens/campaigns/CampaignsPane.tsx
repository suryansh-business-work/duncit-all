import { ScrollView } from 'react-native';

import { MOBILE } from '@/constants/design';
import type { CampaignPerson } from '@/features/campaigns/useLeadCampaigns';
import { CampaignHistory } from './CampaignHistory';

const CONTENT = { padding: MOBILE.gutter };

/** A person's campaigns on a screen that does not scroll by itself. */
export function CampaignsPane({ person }: Readonly<{ person: CampaignPerson }>) {
  return (
    <ScrollView contentContainerStyle={CONTENT}>
      <CampaignHistory person={person} />
    </ScrollView>
  );
}
