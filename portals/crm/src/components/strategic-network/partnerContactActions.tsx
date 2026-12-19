import { NEARBY_LEAD_KIND, type NearbyAnchorType } from '@duncit/utils';
import type { ContactDetails } from '@duncit/strategic-network';
import LeadContactActions from '../LeadContactActions';

interface Partner {
  name: string;
  entity_type: NearbyAnchorType;
  crm_lead_id?: string | null;
}

/** Call, WhatsApp and email on the partner's own CRM lead, so each one is logged there. Without a lead there is nowhere to log it. */
export function partnerContactActions(partner: Partner, contacts: ContactDetails['contacts']) {
  if (!partner.crm_lead_id) return null;
  const first = (field: 'email' | 'phone' | 'whatsapp') => contacts.find((contact) => contact[field])?.[field];
  return (
    <LeadContactActions
      entity={NEARBY_LEAD_KIND[partner.entity_type]}
      leadId={partner.crm_lead_id}
      displayName={partner.name}
      email={first('email')}
      mobile={first('phone')}
      whatsapp={first('whatsapp')}
    />
  );
}
