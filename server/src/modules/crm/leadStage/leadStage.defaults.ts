import { HOST_LEAD_STATUSES, VENUE_LEAD_STATUSES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import type { CleanStage } from './leadStage.rules';

type DefaultStage = Omit<CleanStage, 'id'>;

/**
 * What each built-in status means on the funnel. Every lead already stored
 * carries one of these names, so the first stage list of every type is exactly
 * the list the forms offered before stages became editable — no lead changes.
 */
const BUILT_IN: Record<string, DefaultStage> = {
  New: {
    name: 'New', tone: 'INFO', phase: 'MARKETING', outcome: 'OPEN', probability: 5, target_days: 2,
    description: 'Just added; nobody has spoken to them yet.',
    exit_criteria: 'First contact attempted by call, WhatsApp or email.',
  },
  Contacted: {
    name: 'Contacted', tone: 'ACCENT', phase: 'MARKETING', outcome: 'OPEN', probability: 15, target_days: 5,
    description: 'We reached them and introduced Duncit.',
    exit_criteria: 'They replied and showed interest, or a need was confirmed.',
  },
  Qualified: {
    name: 'Qualified', tone: 'SECONDARY', phase: 'SALES', outcome: 'OPEN', probability: 30, target_days: 7,
    description: 'They fit what Duncit needs and want to talk further.',
    exit_criteria: 'A follow-up call, visit or proposal is agreed.',
  },
  'Follow-up': {
    name: 'Follow-up', tone: 'PRIMARY', phase: 'SALES', outcome: 'OPEN', probability: 45, target_days: 7,
    description: 'Interested; waiting on a call, visit or decision.',
    exit_criteria: 'Terms are being discussed.',
  },
  Negotiation: {
    name: 'Negotiation', tone: 'WARNING', phase: 'SALES', outcome: 'OPEN', probability: 70, target_days: 14,
    description: 'Discussing terms, pricing or commission.',
    exit_criteria: 'They agree and sign up, or decline.',
  },
  Won: {
    name: 'Won', tone: 'SUCCESS', phase: 'SALES', outcome: 'WON', probability: 100, target_days: null,
    description: 'Signed up and onboarded.', exit_criteria: '',
  },
  Lost: {
    name: 'Lost', tone: 'ERROR', phase: 'SALES', outcome: 'LOST', probability: 0, target_days: null,
    description: 'Not going ahead.', exit_criteria: '',
  },
};

const BUILT_IN_ORDER: Record<CrmLeadEntityType, readonly string[]> = {
  VENUE_LEAD: VENUE_LEAD_STATUSES,
  HOST_LEAD: HOST_LEAD_STATUSES,
  ECOMM_LEAD: HOST_LEAD_STATUSES,
  CREATOR_LEAD: HOST_LEAD_STATUSES,
  COMMUNITY_LEAD: HOST_LEAD_STATUSES,
};

/** The stage list a lead type starts with, in order. */
export function defaultStages(entityType: CrmLeadEntityType): DefaultStage[] {
  return BUILT_IN_ORDER[entityType].map((name) => {
    const stage = BUILT_IN[name];
    if (!stage) throw new Error(`No built-in stage named ${name}`);
    return { ...stage };
  });
}
