import HubIcon from '@mui/icons-material/Hub';
import type { StrategicType } from '@duncit/gql-types';
import type { useTranslation } from '@duncit/shell';
import { LeadStrategicNetwork, type ContactDetails } from '@duncit/strategic-network';
import type { CrmLeadEntityType } from '../../api/crm.types';
import LeadContactActions from '../LeadContactActions';
import type { LeadTab } from '../LeadTabs';

type Translate = ReturnType<typeof useTranslation>['t'];

const LEAD_ENTITY: Readonly<Record<StrategicType, CrmLeadEntityType>> = { HOST: 'HOST_LEAD', VENUE: 'VENUE_LEAD', COMMUNITY: 'COMMUNITY_LEAD' };

/** Call, WhatsApp and email on the partner's own CRM lead, so each one is logged there. Without a lead there is nowhere to log it. */
function contactActions({ entity, contacts }: ContactDetails) {
  if (!entity.crm_lead_id) return null;
  const first = (field: 'email' | 'phone' | 'whatsapp') => contacts.find((contact) => contact[field])?.[field];
  return (
    <LeadContactActions
      entity={LEAD_ENTITY[entity.entity_type]}
      leadId={entity.crm_lead_id}
      displayName={entity.name}
      email={first('email')}
      mobile={first('phone')}
      whatsapp={first('whatsapp')}
    />
  );
}

/** The "Strategic Network" tab of a host, venue or community lead. */
export function strategicNetworkTab(type: StrategicType, leadId: string, t: Translate): LeadTab {
  return {
    value: 'strategic-network',
    label: t('strategic.networkTab'),
    icon: <HubIcon fontSize="small" />,
    render: () => <LeadStrategicNetwork type={type} leadId={leadId} tableId="crm.strategic-network" contactActions={contactActions} />,
  };
}
