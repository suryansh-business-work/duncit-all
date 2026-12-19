import HubIcon from '@mui/icons-material/Hub';
import type { StrategicType } from '@duncit/gql-types';
import type { useTranslation } from '@duncit/shell';
import { LeadStrategicNetwork } from '@duncit/strategic-network';
import type { LeadTab } from '../LeadTabs';
import { partnerContactActions } from './partnerContactActions';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The "Strategic Network" tab of a host, venue or community lead. */
export function strategicNetworkTab(type: StrategicType, leadId: string, t: Translate): LeadTab {
  return {
    value: 'strategic-network',
    label: t('strategic.networkTab'),
    icon: <HubIcon fontSize="small" />,
    render: () => <LeadStrategicNetwork type={type} leadId={leadId} tableId="crm.strategic-network" contactActions={({ entity, contacts }) => partnerContactActions(entity, contacts)} />,
  };
}
