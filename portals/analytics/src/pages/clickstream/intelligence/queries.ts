import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ClickstreamAttribution,
  ClickstreamDropoff,
  ClickstreamFeatureAdoption,
  ClickstreamFilterInput,
  ClickstreamFrustration,
  ClickstreamInsights,
  ClickstreamPredictions,
  ClickstreamRootCause,
  ClickstreamSegments,
  ClickstreamUxQuality,
  ProductFunnel,
  ProductRetention,
  QueryGetClickstreamConversionFunnelArgs,
  QueryGetClickstreamRetentionCohortsArgs,
  QueryGetClickstreamRootCauseAnalysisArgs,
} from '@duncit/gql-types';

type Filtered<K extends string, T> = TypedDocumentNode<Record<K, T>, { filter?: ClickstreamFilterInput | null }>;

export const CLICKSTREAM_FUNNEL: TypedDocumentNode<{ getClickstreamConversionFunnel: ProductFunnel }, QueryGetClickstreamConversionFunnelArgs> = gql`
  query ClickstreamConversionFunnel($steps: [ProductFunnelStepInput!]!, $window_days: Int, $filter: ClickstreamFilterInput) {
    getClickstreamConversionFunnel(steps: $steps, window_days: $window_days, filter: $filter) {
      window_days
      truncated
      steps { kind value entered conversion_from_previous conversion_from_start dropped median_ms_from_previous }
    }
  }
`;

/** The event names and screens a funnel step can match. */
export const CLICKSTREAM_FUNNEL_OPTIONS: TypedDocumentNode<
  { getClickstreamEventRegistry: Array<{ name: string }>; getClickstreamScreenPerformance: { screens: Array<{ screen_name: string }> } },
  { filter?: ClickstreamFilterInput | null }
> = gql`
  query ClickstreamFunnelOptions($filter: ClickstreamFilterInput) {
    getClickstreamEventRegistry { name }
    getClickstreamScreenPerformance(filter: $filter, limit: 100) { screens { screen_name } }
  }
`;

export const CLICKSTREAM_DROPOFF: Filtered<'getClickstreamDropoffAnalysis', ClickstreamDropoff> = gql`
  query ClickstreamDropoff($filter: ClickstreamFilterInput) {
    getClickstreamDropoffAnalysis(filter: $filter, limit: 50) {
      screens { screen_name sessions exits exit_rate }
      booking { started completed abandoned by_exit_screen { key count } }
    }
  }
`;

export const CLICKSTREAM_INSIGHTS: Filtered<'getClickstreamBehaviourInsights', ClickstreamInsights> = gql`
  query ClickstreamInsights($filter: ClickstreamFilterInput) {
    getClickstreamBehaviourInsights(filter: $filter) {
      note
      frustration_events
      insights { id kind basis severity title detail metric value baseline sample confidence evidence { type key count } }
    }
  }
`;

export const CLICKSTREAM_ADOPTION: Filtered<'getClickstreamFeatureAdoption', ClickstreamFeatureAdoption> = gql`
  query ClickstreamAdoption($filter: ClickstreamFilterInput) {
    getClickstreamFeatureAdoption(filter: $filter) {
      active_users
      features { key users adoption underutilized }
    }
  }
`;

export const CLICKSTREAM_RETENTION_COHORTS: TypedDocumentNode<
  { getClickstreamRetentionCohorts: ProductRetention; getClickstreamCohorts: ClickstreamSegments },
  QueryGetClickstreamRetentionCohortsArgs
> = gql`
  query ClickstreamRetentionCohorts($basis: ProductCohortBasis!, $granularity: AnalyticsGranularity, $filter: ClickstreamFilterInput) {
    getClickstreamRetentionCohorts(basis: $basis, granularity: $granularity, filter: $filter) {
      basis
      granularity
      offsets
      average
      rows { cohort size retained }
    }
    getClickstreamCohorts(filter: $filter) {
      basis
      segments { key count }
    }
  }
`;

export const CLICKSTREAM_ATTRIBUTION: Filtered<'getClickstreamCampaignAttribution', ClickstreamAttribution> = gql`
  query ClickstreamAttribution($filter: ClickstreamFilterInput) {
    getClickstreamCampaignAttribution(filter: $filter) {
      basis
      campaigns { campaign source sessions members converted conversion_rate }
    }
  }
`;

export const CLICKSTREAM_UX_QUALITY: TypedDocumentNode<
  { getClickstreamUxQuality: ClickstreamUxQuality; getClickstreamFrustrationAnalysis: ClickstreamFrustration },
  { filter?: ClickstreamFilterInput | null }
> = gql`
  query ClickstreamUxQuality($filter: ClickstreamFilterInput) {
    getClickstreamUxQuality(filter: $filter) {
      overall
      screens { screen_name score views confidence }
    }
    getClickstreamFrustrationAnalysis(filter: $filter) {
      total
      rage_click_rate
      by_kind { key count }
      by_screen { key count }
      by_component { key count }
    }
  }
`;

export const CLICKSTREAM_ROOT_CAUSE: TypedDocumentNode<{ getClickstreamRootCauseAnalysis: ClickstreamRootCause }, QueryGetClickstreamRootCauseAnalysisArgs> = gql`
  query ClickstreamRootCause($event_name: String, $error_code: String, $action_status: String, $filter: ClickstreamFilterInput) {
    getClickstreamRootCauseAnalysis(event_name: $event_name, error_code: $error_code, action_status: $action_status, filter: $filter) {
      failures
      sampled_failures
      note
      factors { dimension value failures failure_share baseline_share lift confidence }
      preceding_steps { trail count }
      ai { summary hypotheses next_steps }
    }
  }
`;

export const CLICKSTREAM_PREDICTIONS: Filtered<'getClickstreamPredictions', ClickstreamPredictions> = gql`
  query ClickstreamPredictions($filter: ClickstreamFilterInput) {
    getClickstreamPredictions(filter: $filter, limit: 50) {
      basis
      method
      members_scored
      at_risk { user_id churn_risk conversion_probability factors { idle_days session_decline frustration_events } }
      likely_to_convert { user_id churn_risk conversion_probability factors { idle_days session_decline frustration_events } }
    }
  }
`;
