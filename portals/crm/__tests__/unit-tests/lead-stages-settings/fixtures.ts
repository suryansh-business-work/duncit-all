import type { LeadStage } from '@/api/leadStages.gql';

const stage = (over: Partial<LeadStage> & Pick<LeadStage, 'id' | 'name'>): LeadStage => ({
  __typename: 'CrmLeadStage',
  description: '',
  exit_criteria: '',
  tone: 'INFO',
  phase: 'SALES',
  outcome: 'OPEN',
  probability: 0,
  target_days: null,
  lead_count: 0,
  ...over,
});

/** A host-lead pipeline: three open stages, Won, and one Lost stage, with leads in some. */
export const savedStages = (): LeadStage[] => [
  stage({ id: 's-new', name: 'New', phase: 'MARKETING', tone: 'PRIMARY', probability: 10, target_days: 3, lead_count: 5 }),
  stage({ id: 's-contacted', name: 'Contacted', phase: 'MARKETING', probability: 30 }),
  stage({ id: 's-proposal', name: 'Proposal', probability: 60, target_days: 7, lead_count: 4, description: 'Proposal sent.' }),
  stage({ id: 's-won', name: 'Won', tone: 'SUCCESS', outcome: 'WON', probability: 100, lead_count: 2 }),
  stage({ id: 's-lost', name: 'Not interested', tone: 'ERROR', outcome: 'LOST', lead_count: 1 }),
];

/** The input saveCrmLeadStages gets for the saved pipeline, unchanged. */
export const savedInput = () => [
  { id: 's-new', name: 'New', description: '', exit_criteria: '', tone: 'PRIMARY', phase: 'MARKETING', outcome: 'OPEN', probability: 10, target_days: 3 },
  { id: 's-contacted', name: 'Contacted', description: '', exit_criteria: '', tone: 'INFO', phase: 'MARKETING', outcome: 'OPEN', probability: 30, target_days: null },
  { id: 's-proposal', name: 'Proposal', description: 'Proposal sent.', exit_criteria: '', tone: 'INFO', phase: 'SALES', outcome: 'OPEN', probability: 60, target_days: 7 },
  { id: 's-won', name: 'Won', description: '', exit_criteria: '', tone: 'SUCCESS', phase: 'SALES', outcome: 'WON', probability: null, target_days: null },
  { id: 's-lost', name: 'Not interested', description: '', exit_criteria: '', tone: 'ERROR', phase: 'SALES', outcome: 'LOST', probability: null, target_days: null },
];
