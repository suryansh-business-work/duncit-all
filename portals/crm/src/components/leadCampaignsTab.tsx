import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import { CampaignHistory } from '@duncit/campaign-history';
import type { useTranslation } from '@duncit/shell';
import type { CrmLeadEntityType } from '../api/crm.types';
import { leadCampaignSource } from '../api/leadCampaigns.gql';
import type { LeadTab } from './LeadTabs';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The "Campaigns" tab every lead detail page shows: each marketing campaign the lead was part of. */
export function leadCampaignsTab(entity: CrmLeadEntityType, leadId: string, t: Translate): LeadTab {
  return {
    value: 'campaigns',
    label: t('crm.common.campaigns'),
    icon: <CampaignOutlinedIcon fontSize="small" />,
    render: () => <CampaignHistory source={leadCampaignSource(entity, leadId)} />,
  };
}
