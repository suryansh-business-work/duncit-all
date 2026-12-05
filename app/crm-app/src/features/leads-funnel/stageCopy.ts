import {
  CRM_STAGE_PHASES,
  type CrmStageOutcome,
  type CrmStagePhase,
  type CrmStageTone,
} from '@duncit/utils';

import type { CrmLeadFunnelActionPriority } from '@/generated/graphql/graphql';

/**
 * The words for each stage vocabulary value — the portal's crmFunnel.* copy,
 * as literal keys so the localization gate sees every one.
 */
export const PHASE_KEY: Readonly<Record<CrmStagePhase, string>> = {
  MARKETING: 'crmFunnel.phase.MARKETING',
  SALES: 'crmFunnel.phase.SALES',
};

const isPhase = (value: string): value is CrmStagePhase =>
  (CRM_STAGE_PHASES as readonly string[]).includes(value);

/** A funnel half's words; anything the app does not know is drawn as Sales, the server's default half. */
export const phaseKey = (phase: string): string =>
  isPhase(phase) ? PHASE_KEY[phase] : PHASE_KEY.SALES;

export const OUTCOME_KEY: Readonly<Record<CrmStageOutcome, string>> = {
  OPEN: 'crmFunnel.outcome.OPEN',
  WON: 'crmFunnel.outcome.WON',
  LOST: 'crmFunnel.outcome.LOST',
};

/** The stage editor's outcome choices, which say what each outcome means. */
export const OUTCOME_OPTION_KEY: Readonly<Record<CrmStageOutcome, string>> = {
  OPEN: 'crmFunnel.stages.outcomeOption.OPEN',
  WON: 'crmFunnel.stages.outcomeOption.WON',
  LOST: 'crmFunnel.stages.outcomeOption.LOST',
};

export const TONE_KEY: Readonly<Record<CrmStageTone, string>> = {
  PRIMARY: 'crmFunnel.stages.tone.PRIMARY',
  INFO: 'crmFunnel.stages.tone.INFO',
  ACCENT: 'crmFunnel.stages.tone.ACCENT',
  SECONDARY: 'crmFunnel.stages.tone.SECONDARY',
  WARNING: 'crmFunnel.stages.tone.WARNING',
  SUCCESS: 'crmFunnel.stages.tone.SUCCESS',
  ERROR: 'crmFunnel.stages.tone.ERROR',
  NEUTRAL: 'crmFunnel.stages.tone.NEUTRAL',
};

export const PRIORITY_KEY: Readonly<Record<CrmLeadFunnelActionPriority, string>> = {
  HIGH: 'crmFunnel.ai.priority.HIGH',
  MEDIUM: 'crmFunnel.ai.priority.MEDIUM',
  LOW: 'crmFunnel.ai.priority.LOW',
};
