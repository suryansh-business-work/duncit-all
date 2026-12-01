import { CampaignHistory } from '@/screens/campaigns/CampaignHistory';
import type { LeadTabProps } from './parts/tabTypes';

/** The portal's Campaigns tab, for every kind of lead: each marketing campaign it was part of. */
export function CampaignsTab({ kind, id }: Readonly<LeadTabProps>) {
  return <CampaignHistory person={{ lead_type: kind, lead_id: id }} />;
}
