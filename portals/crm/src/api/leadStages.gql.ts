import { gql } from '@apollo/client';
import type {
  CrmLeadFunnel,
  CrmLeadFunnelAction,
  CrmLeadFunnelInsight,
  CrmLeadFunnelLost,
  CrmLeadFunnelStage,
  CrmLeadFunnelTotals,
  CrmLeadFunnelTypeSummary,
  CrmLeadStage,
  CrmLeadStageDraft,
  CrmLeadStageSuggestion,
  CrmLeadStatusChoice,
  CrmLeadStatusState,
} from '@duncit/gql-types';

/**
 * CRM › Leads › CRM Leads Funnel and CRM › Leads › Settings › Lead Stages.
 * Each document asks for what its screen draws and nothing more. Funnel steps
 * are read without their id on purpose: the same stage carries different counts
 * under each filter, and a normalised id would let one funnel overwrite another
 * in the cache.
 */

const STAGE_FIELDS = `id name description exit_criteria tone phase outcome probability target_days lead_count`;
const DRAFT_FIELDS = `id name description exit_criteria tone phase outcome probability target_days`;

export const LEAD_STAGES = gql`
  query CrmLeadStages($entity_type: CrmEntityType!) {
    crmLeadStages(entity_type: $entity_type) { ${STAGE_FIELDS} }
  }
`;

export const SAVE_LEAD_STAGES = gql`
  mutation SaveCrmLeadStages($input: SaveCrmLeadStagesInput!) {
    saveCrmLeadStages(input: $input) { ${STAGE_FIELDS} }
  }
`;

export const SUGGEST_LEAD_STAGES = gql`
  mutation SuggestCrmLeadStages($entity_type: CrmEntityType!, $goal: String) {
    suggestCrmLeadStages(entity_type: $entity_type, goal: $goal) {
      stages { ${DRAFT_FIELDS} }
      reason
    }
  }
`;

export const LEAD_FUNNEL = gql`
  query CrmLeadFunnel($input: CrmLeadFunnelInput) {
    crmLeadFunnel(input: $input) {
      stages {
        name tone phase probability current reached
        conversion_from_previous drop_off lost_here stale avg_days_in_stage
      }
      lost { name tone count }
      totals { leads open won lost unstaged stale win_rate conversion_rate expected_wins avg_days_to_win }
      bottleneck
      by_type { entity_type leads won conversion_rate }
      truncated
      generated_at
    }
  }
`;

export const LEAD_FUNNEL_INSIGHTS = gql`
  mutation CrmLeadFunnelInsights($input: CrmLeadFunnelInput) {
    crmLeadFunnelInsights(input: $input) {
      summary
      bottleneck
      actions { title detail stage priority }
      risks
      generated_at
    }
  }
`;

/** One lead's stage and the stages it may move to (forward only). */
export const LEAD_STATUS = gql`
  query CrmLeadStatus($entity_type: CrmEntityType!, $id: ID!) {
    crmLeadStatus(entity_type: $entity_type, id: $id) {
      entity_type id lead_status
      stages { name allowed }
    }
  }
`;

/** Moves one lead to a later stage; only its status changes. */
export const SET_LEAD_STATUS = gql`
  mutation SetCrmLeadStatus($entity_type: CrmEntityType!, $id: ID!, $lead_status: String!) {
    setCrmLeadStatus(entity_type: $entity_type, id: $id, lead_status: $lead_status) {
      entity_type id lead_status
      stages { name allowed }
    }
  }
`;

// Every object carries the `__typename` Apollo answers with, so test fixtures can be typed the way the API answers.

export type LeadStage = Pick<
  CrmLeadStage,
  '__typename' | 'id' | 'name' | 'description' | 'exit_criteria' | 'tone' | 'phase' | 'outcome' | 'probability' | 'target_days' | 'lead_count'
>;
export type LeadStageDraft = Pick<
  CrmLeadStageDraft,
  '__typename' | 'id' | 'name' | 'description' | 'exit_criteria' | 'tone' | 'phase' | 'outcome' | 'probability' | 'target_days'
>;
export interface LeadStageSuggestion extends Pick<CrmLeadStageSuggestion, '__typename' | 'reason'> {
  stages: LeadStageDraft[];
}

export type FunnelStage = Pick<
  CrmLeadFunnelStage,
  | '__typename'
  | 'name'
  | 'tone'
  | 'phase'
  | 'probability'
  | 'current'
  | 'reached'
  | 'conversion_from_previous'
  | 'drop_off'
  | 'lost_here'
  | 'stale'
  | 'avg_days_in_stage'
>;
export type FunnelLost = Pick<CrmLeadFunnelLost, '__typename' | 'name' | 'tone' | 'count'>;
export type FunnelTotals = CrmLeadFunnelTotals;
export type FunnelTypeSummary = Pick<CrmLeadFunnelTypeSummary, '__typename' | 'entity_type' | 'leads' | 'won' | 'conversion_rate'>;

export interface LeadFunnel extends Pick<CrmLeadFunnel, '__typename' | 'bottleneck' | 'truncated' | 'generated_at'> {
  stages: FunnelStage[];
  lost: FunnelLost[];
  totals: FunnelTotals;
  by_type: FunnelTypeSummary[];
}

export interface LeadStatusState extends Pick<CrmLeadStatusState, '__typename' | 'entity_type' | 'id' | 'lead_status'> {
  stages: Pick<CrmLeadStatusChoice, '__typename' | 'name' | 'allowed'>[];
}

export type FunnelAction = Pick<CrmLeadFunnelAction, '__typename' | 'title' | 'detail' | 'stage' | 'priority'>;
export interface FunnelInsight extends Pick<CrmLeadFunnelInsight, '__typename' | 'summary' | 'bottleneck' | 'risks' | 'generated_at'> {
  actions: FunnelAction[];
}
