import { PRIORITIES } from '@modules/crm/crm/crm.constants';
import type { FieldDocs } from '../field-docs';
import { FILTERS } from './crm-lead-funnel.docs';

/** CRM › Leads › Leads Dashboard: the same filters as the CRM Leads Funnel, plus priority. */
export const CRM_LEADS_DASHBOARD_DOCS: FieldDocs = {
  'QUERY:crmLeadsDashboard': {
    summary:
      'CRM: the Leads Dashboard — total leads of every type added together (grand_total also counts the WhatsApp leads), open, won, lost, conversion and win rate, unassigned, high-priority and overdue leads, the average quality score, and breakdowns by type, stage, priority, source, city, quality band, follow-up, lead age, contact details and owner, with a trend. Rates are 0-1; a null rate or average means nothing to divide: say “not enough data”, never 0.',
    args: {
      ...FILTERS,
      input: 'Which leads the dashboard reads; every field is optional, and left out it reads every lead of every type plus the WhatsApp leads.',
      'input.entity_type': 'The lead type: VENUE_LEAD, HOST_LEAD, ECOMM_LEAD, CREATOR_LEAD or COMMUNITY_LEAD. Leave out for every type added together (and the WhatsApp leads).',
      'input.priority': `Only leads of this priority: ${PRIORITIES.join(', ')}. Leave out for any priority.`,
    },
  },
  'QUERY:crmMyActivity': {
    summary:
      'CRM home, Your recent activity: what the signed-in person did in a window of days — outbound calls placed and how many different numbers, lead stages moved, and manual logs added, edited and deleted — in totals and a point per day (per month past two months). Always the caller’s own work; it cannot read anyone else’s.',
    args: {
      input: 'The window of days to count; both ends are required.',
      'input.from': 'The first day counted, yyyy-MM-dd, read in the admin’s time zone.',
      'input.to': 'The last day counted, yyyy-MM-dd, on or after from and at most two years later.',
    },
  },
};
