import type { InAppPromptDef } from '../prompt.types';
import { MODERATION_PROMPTS } from './moderation.prompts';
import { GENERATION_PROMPTS } from './generation.prompts';
import { SUPPORT_PROMPTS } from './support.prompts';
import { CRM_PROMPTS } from './crm.prompts';
import { CRM_LEAD_AI_PROMPTS } from './crmLeadAi.prompts';
import { CRM_WHATSAPP_PROMPTS } from './crmWhatsapp.prompts';
import { CRM_LEAD_RESEARCH_PROMPTS } from './crmLeadResearch.prompts';
import { CRM_STRATEGIC_PROMPTS } from './crmStrategic.prompts';
import { CRM_LEAD_FUNNEL_PROMPTS } from './crmLeadFunnel.prompts';
import { PLATFORM_PROMPTS } from './platform.prompts';
import { MARKETING_PROMPTS } from './marketing.prompts';
import { COMPETITOR_PROMPTS } from './competitors.prompts';
import { IG_LEAD_PROMPTS } from './igLeads.prompts';
import { REELS_PROMPTS } from './reels.prompts';
import { SIMULATOR_PROMPTS } from './simulator.prompts';
import { VIDEO_GEN_PROMPTS } from './videoGen.prompts';
import { AGENT_PROMPTS } from './agents.prompts';
import { OUTREACH_PROMPTS } from './outreach.prompts';
import { INBOX_PROMPTS } from './inbox.prompts';
import { SOCIAL_CHAT_PROMPTS } from './socialChat.prompts';
import { SOCIAL_AUTOMATION_PROMPTS } from './socialAutomation.prompts';
import { POD_PROMO_PROMPTS } from './podPromo.prompts';
import { LIBRARY_PROMPTS } from './library.prompts';
import { ASK_DUNCIT_PROMPTS } from './askDuncit.prompts';
import { FINANCE_PROMPTS } from './finance.prompts';
import { INTEL_PROMPTS } from './intel.prompts';
import { SPEECH_PROMPTS } from './speech.prompts';
import { NOTETAKER_PROMPTS } from './notetaker.prompts';
import { WORKFLOW_PROMPTS } from './workflow.prompts';
import { VIDEO_CAPTION_PROMPTS } from './videoCaptions.prompts';
import { TABLE_AI_SEARCH_PROMPTS } from './tableAiSearch.prompts';
import { SEARCH_PROMPTS } from './search.prompts';
import { EMAIL_WARMUP_PROMPTS } from './emailWarmup.prompts';
import { VENUE_REPUTATION_PROMPTS } from './venueReputation.prompts';
import { LEARNING_ASK_PROMPTS } from './learningAsk.prompts';
import { HOST_VENUE_PROMPTS } from './hostVenue.prompts';

/**
 * Every CODE prompt the product runs on — the "Code Inside Prompt" half of the
 * AI Library.
 *
 * This file is the DEFAULT copy only. On boot each entry is seeded into the
 * library (once), and from then on the call site reads the live row, so an
 * operator edits prompts in the AI portal and never in code. Rows seeded from
 * here are `kind: CODE`: they cannot be created or deleted from the portal, and
 * "Reset" restores the text written here.
 *
 * Split by area rather than kept in one list because the areas are edited by
 * different people at different times, and a 900-line array is a merge conflict
 * waiting to happen.
 */
export const CODE_PROMPTS: readonly InAppPromptDef[] = [
  ...MODERATION_PROMPTS,
  ...GENERATION_PROMPTS,
  ...SUPPORT_PROMPTS,
  ...CRM_PROMPTS,
  ...CRM_LEAD_AI_PROMPTS,
  ...CRM_WHATSAPP_PROMPTS,
  ...CRM_LEAD_RESEARCH_PROMPTS,
  ...CRM_STRATEGIC_PROMPTS,
  ...CRM_LEAD_FUNNEL_PROMPTS,
  ...PLATFORM_PROMPTS,
  ...MARKETING_PROMPTS,
  ...IG_LEAD_PROMPTS,
  ...COMPETITOR_PROMPTS,
  ...REELS_PROMPTS,
  ...SIMULATOR_PROMPTS,
  ...VIDEO_CAPTION_PROMPTS,
  ...VIDEO_GEN_PROMPTS,
  ...AGENT_PROMPTS,
  ...OUTREACH_PROMPTS,
  ...INBOX_PROMPTS,
  ...SOCIAL_CHAT_PROMPTS,
  ...SOCIAL_AUTOMATION_PROMPTS,
  ...POD_PROMO_PROMPTS,
  ...LIBRARY_PROMPTS,
  ...SPEECH_PROMPTS,
  ...NOTETAKER_PROMPTS,
  ...WORKFLOW_PROMPTS,
  ...ASK_DUNCIT_PROMPTS,
  ...HOST_VENUE_PROMPTS,
  ...FINANCE_PROMPTS,
  ...INTEL_PROMPTS,
  ...TABLE_AI_SEARCH_PROMPTS,
  ...SEARCH_PROMPTS,
  ...EMAIL_WARMUP_PROMPTS,
  ...VENUE_REPUTATION_PROMPTS,
  ...LEARNING_ASK_PROMPTS,
];

export const CODE_PROMPT_BY_KEY = new Map(CODE_PROMPTS.map((p) => [p.key, p]));

/**
 * Two catalogue entries under one key would seed one row and silently drop the
 * other, so the duplicate is caught at import time rather than at 3am. Thrown
 * from module scope on purpose: a catalogue this broken must not boot.
 */
if (CODE_PROMPT_BY_KEY.size !== CODE_PROMPTS.length) {
  const seen = new Set<string>();
  const dupes = CODE_PROMPTS.map((p) => p.key).filter((key) => !seen.add(key));
  throw new Error(`Duplicate prompt key(s) in the AI catalogue: ${dupes.join(', ')}`);
}
