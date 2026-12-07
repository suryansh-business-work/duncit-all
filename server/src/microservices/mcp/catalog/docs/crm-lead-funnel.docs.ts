import { STAGE_LIMITS as L } from '@modules/crm/leadStage/leadStage.rules';
import type { ArgDoc, FieldDocs } from '../field-docs';

/** CRM › Leads › CRM Leads Funnel and CRM › Leads › Settings › Lead Stages. */

const LEAD_TYPE = 'The lead type: VENUE_LEAD, HOST_LEAD, ECOMM_LEAD, CREATOR_LEAD or COMMUNITY_LEAD.';
const DAY = 'yyyy-MM-dd, read in the admin’s time zone.';
const LEAD_ID = 'The lead’s id, from search_crm_leads or the lead list of that type.';

export const FILTERS: Readonly<Record<string, string>> = {
  input: 'Which leads the funnel reads; every field is optional, and left out it reads every lead of every type.',
  'input.entity_type': `${LEAD_TYPE} Leave out for every lead type folded into one funnel (stages with the same name meet; every Won stage is one step).`,
  'input.from': `Only leads created on or after this day, ${DAY} Leave out for no start.`,
  'input.to': `Only leads created on or before this day, ${DAY} Must not be before from.`,
  'input.assigned_user_id': 'Only leads assigned to this CRM team member: an id from the CRM assignee list. Leave out for everyone.',
  'input.lead_source': 'Only leads from this source, exactly as the lead form stores it. Leave out for any source.',
  'input.city': 'Only leads in this city, whole name, any case. Leave out for every city.',
};

const PROBABILITY: ArgDoc = { text: 'Win chance of a lead in this open stage, a whole number 0 to 100. Ignored on Won (100) and Lost (0) stages.', minimum: 0, maximum: 100 };
const TARGET_DAYS: ArgDoc = {
  text: `Days a lead may stay in this open stage before it counts as stale, 1 to ${L.maxTargetDays}; null or left out for no limit. Ignored on Won and Lost stages.`,
  minimum: 1,
  maximum: L.maxTargetDays,
};

export const CRM_LEAD_FUNNEL_DOCS: FieldDocs = {
  'QUERY:crmLeadStages': {
    summary: 'CRM: a lead type’s stages in funnel order with how many leads sit in each now. Read this before saveCrmLeadStages: the save replaces the whole list.',
    args: { entity_type: LEAD_TYPE },
  },
  'QUERY:crmLeadStatus': {
    summary:
      'CRM: one lead’s status and every stage of its pipeline in funnel order; allowed is false for a stage before the lead’s own, because a lead only moves forward. Read this before setCrmLeadStatus.',
    args: { entity_type: LEAD_TYPE, id: LEAD_ID },
  },
  'MUTATION:setCrmLeadStatus': {
    summary:
      'CRM: moves one lead to another stage. Forward only: a stage before the lead’s own is refused (EARLIER_STAGE). Only the status changes and it is saved in the lead’s history. Tell the user the old and the new stage.',
    args: {
      entity_type: LEAD_TYPE,
      id: LEAD_ID,
      lead_status: { text: 'The stage name to move the lead to, exactly as crmLeadStatus lists it with allowed true (any case).', minLength: 1, maxLength: L.name },
    },
  },
  'QUERY:crmLeadFunnel': {
    summary:
      'CRM: the CRM Leads Funnel — per stage how many leads reached it, are in it now, were lost from it and are stale, plus win rate, expected wins and the bottleneck. A null rate means nothing to divide: say “not enough data”, never 0.',
    args: FILTERS,
  },
  'MUTATION:crmLeadFunnelInsights': {
    summary: 'CRM: AI reads the funnel’s numbers (no lead names or contacts) for the same filters and answers a summary, the bottleneck, next actions and risks. Nothing is changed.',
    args: FILTERS,
  },
  'MUTATION:suggestCrmLeadStages': {
    summary: 'CRM: AI suggests a whole stage list for a lead type. Nothing is saved: show it to the user, and save it with saveCrmLeadStages only after they say yes.',
    args: {
      entity_type: LEAD_TYPE,
      goal: { text: 'What the user wants the pipeline to capture, in their words. Leave out to improve the current list.', maxLength: L.goal },
    },
  },
  'MUTATION:saveCrmLeadStages': {
    summary:
      'CRM: replaces a lead type’s whole stage list. Read crmLeadStages first, show the user the old and new list, and confirm. A renamed stage keeps its leads; a removed stage that still has leads needs a reassign row. Each moved lead is saved in its history.',
    args: {
      input: 'The lead type and its whole new stage list.',
      'input.entity_type': LEAD_TYPE,
      'input.stages': `The whole list in funnel order, ${L.minStages} to ${L.maxStages} stages: open stages first, then exactly one Won stage, then any Lost stages. A stage left out is removed.`,
      'input.stages[].id': 'The stage’s id from crmLeadStages to keep (or rename) it; leave out for a new stage.',
      'input.stages[].name': { text: 'The stage name leads show as their status; each name once in the list, any case.', minLength: 1, maxLength: L.name },
      'input.stages[].description': { text: 'What a lead in this stage looks like.', maxLength: L.description },
      'input.stages[].exit_criteria': { text: 'What must be true before a lead moves on; the team and the AI read it.', maxLength: L.exitCriteria },
      'input.stages[].tone': 'The colour it is drawn in: PRIMARY, INFO, ACCENT, SECONDARY, WARNING, SUCCESS, ERROR or NEUTRAL.',
      'input.stages[].phase': 'The funnel half it is drawn in: MARKETING (first touch, interest) or SALES (qualification to close). Won and Lost stages are SALES.',
      'input.stages[].outcome': 'OPEN while a lead is being worked, WON for the one goal stage, LOST for a stage that closes a lead without a win.',
      'input.stages[].probability': PROBABILITY,
      'input.stages[].target_days': TARGET_DAYS,
      'input.reassign': 'Where the leads of each removed stage go; needed only for a removed stage that still has leads (lead_count above 0).',
      'input.reassign[].from': 'The removed stage’s current name, as crmLeadStages shows it.',
      'input.reassign[].to': 'The name of a stage in the new list that its leads move to.',
    },
  },
};
