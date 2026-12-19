import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import type { useTranslation } from '@duncit/shell';
import { LeadNearby } from '@duncit/strategic-network';
import type { CrmLeadEntityType } from '../../api/crm.types';
import type { LeadTab } from '../LeadTabs';
import { partnerContactActions } from './partnerContactActions';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The "Nearby" tab of every lead: hosts, venues, creators and communities Duncit already has around it. */
export function nearbyTab(entity: CrmLeadEntityType, leadId: string, t: Translate): LeadTab {
  return {
    value: 'nearby',
    label: t('strategic.nearby.tab'),
    icon: <TravelExploreIcon fontSize="small" />,
    render: () => <LeadNearby leadType={entity} leadId={leadId} tableId="crm.nearby" contactActions={({ match, contacts }) => partnerContactActions(match, contacts)} />,
  };
}
