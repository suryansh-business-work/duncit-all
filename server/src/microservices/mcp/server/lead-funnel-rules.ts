import { META_CONFIRM, META_REASON } from '../mcp.constants';
import { DATA_RULE, lines, promptValue, type McpPrompt } from './prompt-kit';

/** How an agent works CRM › Leads › CRM Leads Funnel and the Lead Stages settings: figures as measured, and a stage list changed only on a yes. */
export const LEAD_FUNNEL_RULE =
  'CRM Leads Funnel: each lead type (VENUE_LEAD, HOST_LEAD, ECOMM_LEAD, CREATOR_LEAD, COMMUNITY_LEAD) has its own stages, and a lead’s lead_status is the name of one of them. crm_crm_lead_stages lists a type’s stages with how many leads sit in each; crm_crm_lead_funnel shows how far leads get (reached, here now, lost here, stale, win rate, expected wins, bottleneck), for one type or all of them, with optional dates, assignee, source and city. A null rate is “not enough data”, never 0; say when truncated is true or unstaged is above 0. crm_crm_lead_funnel_insights is the AI’s reading of those numbers: give it as advice, never as fact. To change stages read crm_crm_lead_stages first: crm_save_crm_lead_stages replaces the whole list. Show the user the old and the new list, every stage removed with its lead_count and where those leads move (reassign), and call it with mcp_confirm: true only after they say yes. crm_suggest_crm_lead_stages only suggests: nothing is saved until the user approves it. To move one lead, read crm_crm_lead_status: it lists the lead’s stages and which ones it may move to (allowed). A lead only moves forward, so crm_set_crm_lead_status cannot be undone: show the user the current and the new stage and call it with mcp_confirm: true only after they say yes. Never invent a stage, a figure or a lead.';

/** Ready-made prompts for the funnel: where leads stall, and a stage list fit for the work. */
export const LEAD_FUNNEL_PROMPTS: readonly McpPrompt[] = [
  {
    name: 'crm_funnel_review',
    title: 'CRM funnel review',
    description: 'Where CRM leads stall or are lost, stage by stage, and what to do about it.',
    arguments: [{ name: 'lead_type', description: 'VENUE_LEAD, HOST_LEAD, ECOMM_LEAD, CREATOR_LEAD or COMMUNITY_LEAD. Leave empty for all lead types.' }],
    tools: ['crm_crm_lead_funnel', 'crm_crm_lead_funnel_insights', 'crm_crm_lead_stages'],
    render: (args) => {
      const type = promptValue(args.lead_type);
      const scope = type ? `entity_type ${type}` : 'no entity_type (every lead type)';
      return lines(
        `Review the CRM Leads Funnel for ${type ?? 'all lead types'}.`,
        `1. Read crm_crm_lead_funnel with ${scope}.`,
        '2. Show a table: each stage with reached, here now, conversion from the stage before, lost here, stale and average days. Write “not enough data” where a rate is null.',
        '3. Tell me the win rate, expected wins and the bottleneck, and say so when truncated is true or unstaged is above 0.',
        `4. Ask me whether to get AI insights. Only after I say yes call crm_crm_lead_funnel_insights with the same input and ${META_REASON}, and give its actions as suggestions.`,
        DATA_RULE
      );
    },
  },
  {
    name: 'crm_stage_redesign',
    title: 'Redesign CRM lead stages',
    description: 'Suggest a better stage list for one lead type and save it only after you approve it.',
    arguments: [
      { name: 'lead_type', description: 'VENUE_LEAD, HOST_LEAD, ECOMM_LEAD, CREATOR_LEAD or COMMUNITY_LEAD. Leave empty to be asked.' },
      { name: 'goal', description: 'What the stages should capture. Leave empty to improve the current list.' },
    ],
    tools: ['crm_crm_lead_stages', 'crm_suggest_crm_lead_stages', 'crm_save_crm_lead_stages'],
    render: (args) => {
      const type = promptValue(args.lead_type) ?? 'the lead type I name (ask me which one)';
      const goal = promptValue(args.goal);
      const goalPart = goal ? `, so that: "${goal}"` : '';
      return lines(
        `Redesign the CRM lead stages of ${type}${goalPart}.`,
        '1. Read crm_crm_lead_stages and show me the current list with each stage’s lead_count.',
        `2. Call crm_suggest_crm_lead_stages with ${META_REASON}${goal ? ' and the goal' : ''}, and show me the old and new list side by side with its reason.`,
        '3. For every current stage the new list drops that still has leads, ask me which new stage its leads move to.',
        `4. Only after I say yes call crm_save_crm_lead_stages with the whole list, the reassign rows, ${META_REASON} and ${META_CONFIRM}: true. If it refuses, show me each issue and change nothing until I decide.`,
        DATA_RULE
      );
    },
  },
];
