import { useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { WA_LEAD_OF_PHONE, type LeadOfPhone } from '../browser.gql';

const ONE = 1;

/** Someone who asked to stop may be answered only after they wrote again. */
export function isOptedOut(lead: Pick<LeadOfPhone, 'opted_out_at' | 'last_received_at'>): boolean {
  if (!lead.opted_out_at) return false;
  return !lead.last_received_at || new Date(lead.last_received_at) <= new Date(lead.opted_out_at);
}

/** The lead with this number, once the person is one. */
export function useLeadOfPhone(phone: string, isLead: boolean) {
  const { t } = useTranslation();
  const { data } = useQuery<{ waUserLeads: { items: LeadOfPhone[] } }>(WA_LEAD_OF_PHONE, {
    variables: { input: { page: 1, page_size: ONE, filters: [{ field: 'phone', op: 'eq', value: phone }] } },
    skip: !isLead || !phone,
    fetchPolicy: 'cache-and-network',
  });
  const lead = data?.waUserLeads.items.find((item) => item.phone === phone) ?? null;
  return {
    lead,
    /** The answer came and no lead has this number. */
    missing: !!data && !lead,
    blockedReason: lead && isOptedOut(lead) ? t('crmWaGen.person.optedOut') : null,
  };
}
