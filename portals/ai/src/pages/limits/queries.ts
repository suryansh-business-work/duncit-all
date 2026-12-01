import { gql } from '@apollo/client';
import type { AiLimitPeriodKey, AiLimitScopeKey, AiLimitStateKey } from '@duncit/utils';

/** One allowance: a person's, a channel's or an app's. */
export interface Allowance {
  id: string;
  scope: AiLimitScopeKey;
  key: string;
  name: string;
  email: string;
  limit_usd: number | null;
  limit_tokens: number | null;
  bonus_usd: number;
  used_usd: number;
  used_tokens: number;
  calls: number;
  blocked_calls: number;
  percent: number;
  state: AiLimitStateKey;
  custom: boolean;
  note: string;
  last_used_at: string | null;
  updated_by_name: string;
}

export interface LimitSettings {
  enabled: boolean;
  period: AiLimitPeriodKey;
  default_user_usd: number;
  default_user_limit_tokens: number | null;
  default_channel_usd: number;
  exempt_tasks: string[];
  email_admins: boolean;
  email_users: boolean;
  alert_emails: string[];
  updated_by_name: string;
  updated_at: string;
  started_at: string;
}

export interface SubscriptionTotals {
  calls: number;
  people: number;
  estimated_tokens: number;
  duncit_cost_usd: number;
}

export interface LimitsOverview {
  settings: Pick<LimitSettings, 'enabled' | 'period' | 'started_at' | 'default_user_usd'>;
  period_start: string;
  resets_at: string;
  used_usd: number;
  used_tokens: number;
  calls: number;
  blocked_calls: number;
  channels: Allowance[];
  people_total: number;
  people_near: number;
  people_reached: number;
  people_blocked: number;
  top_people: Allowance[];
  pending_requests: number;
  subscription: SubscriptionTotals;
  unpriced_models: string[];
}

export interface UsageRow {
  key: string;
  name: string;
  detail: string;
  calls: number;
  skipped_calls: number;
  total_tokens: number;
  cost_usd: number;
  last_at: string;
}

export interface UsageReport {
  range_days: number;
  calls: number;
  skipped_calls: number;
  total_tokens: number;
  cost_usd: number;
  by_person: UsageRow[];
  by_app: UsageRow[];
  by_device: UsageRow[];
  by_platform: UsageRow[];
  by_feature: UsageRow[];
  by_model: UsageRow[];
  series: Array<{ date: string; calls: number; total_tokens: number; cost_usd: number }>;
}

export interface SubscriptionPerson {
  id: string;
  user_id: string;
  name: string;
  email: string;
  client_name: string;
  calls: number;
  failed_calls: number;
  tools_used: number;
  estimated_tokens: number;
  last_at: string;
}

export interface SubscriptionReport extends SubscriptionTotals {
  range_days: number;
  by_person: SubscriptionPerson[];
  by_client: Array<{ key: string; name: string; calls: number; estimated_tokens: number }>;
  series: Array<{ date: string; calls: number; estimated_tokens: number }>;
}

export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface LimitRequest {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  scope: AiLimitScopeKey;
  key: string;
  requested_usd: number;
  reason: string;
  app_name: string;
  limit_usd: number | null;
  used_usd: number;
  status: RequestStatus;
  granted_usd: number | null;
  grant_mode: 'THIS_PERIOD' | 'ALWAYS' | null;
  decision_note: string;
  decided_by_name: string;
  decided_at: string | null;
  created_at: string;
}

const ALLOWANCE = gql`
  fragment AiAllowanceFields on AiLimitAllowance {
    id
    scope
    key
    name
    email
    limit_usd
    limit_tokens
    bonus_usd
    used_usd
    used_tokens
    calls
    blocked_calls
    percent
    state
    custom
    note
    last_used_at
    updated_by_name
  }
`;

const REPORT_ROW = gql`
  fragment AiUsageRowFields on AiUsageRow {
    key
    name
    detail
    calls
    skipped_calls
    total_tokens
    cost_usd
    last_at
  }
`;

export const AI_LIMITS_OVERVIEW = gql`
  query AiLimitsOverview {
    aiLimitsOverview {
      settings {
        enabled
        period
        started_at
        default_user_usd
      }
      period_start
      resets_at
      used_usd
      used_tokens
      calls
      blocked_calls
      channels {
        ...AiAllowanceFields
      }
      people_total
      people_near
      people_reached
      people_blocked
      top_people {
        ...AiAllowanceFields
      }
      pending_requests
      subscription {
        calls
        people
        estimated_tokens
        duncit_cost_usd
      }
      unpriced_models
    }
  }
  ${ALLOWANCE}
`;

export const AI_LIMIT_PLACES = gql`
  query AiLimitPlaces {
    aiLimitPlaces {
      channels {
        ...AiAllowanceFields
      }
      apps {
        ...AiAllowanceFields
      }
    }
  }
  ${ALLOWANCE}
`;

export const AI_LIMIT_PEOPLE_TABLE = gql`
  query AiLimitPeopleTable($query: TableQueryInput) {
    aiLimitPeopleTable(query: $query) {
      total
      rows {
        ...AiAllowanceFields
      }
    }
  }
  ${ALLOWANCE}
`;

export const AI_LIMIT_ALLOWANCE = gql`
  query AiLimitAllowance($scope: AiLimitScope!, $key: String!) {
    aiLimitAllowance(scope: $scope, key: $key) {
      ...AiAllowanceFields
    }
  }
  ${ALLOWANCE}
`;

export const AI_LIMIT_FIND_PEOPLE = gql`
  query AiLimitFindPeople($search: String!) {
    aiLimitFindPeople(search: $search) {
      id
      name
      email
    }
  }
`;

export const AI_USAGE_REPORT = gql`
  query AiUsageReport($range_days: Int, $user_id: ID, $channel: String, $app: String) {
    aiUsageReport(range_days: $range_days, user_id: $user_id, channel: $channel, app: $app) {
      range_days
      calls
      skipped_calls
      total_tokens
      cost_usd
      by_person {
        ...AiUsageRowFields
      }
      by_app {
        ...AiUsageRowFields
      }
      by_device {
        ...AiUsageRowFields
      }
      by_platform {
        ...AiUsageRowFields
      }
      by_feature {
        ...AiUsageRowFields
      }
      by_model {
        ...AiUsageRowFields
      }
      series {
        date
        calls
        total_tokens
        cost_usd
      }
    }
  }
  ${REPORT_ROW}
`;

export const AI_SUBSCRIPTION_REPORT = gql`
  query AiSubscriptionReport($range_days: Int) {
    aiSubscriptionReport(range_days: $range_days) {
      range_days
      calls
      people
      estimated_tokens
      duncit_cost_usd
      by_person {
        id
        user_id
        name
        email
        client_name
        calls
        failed_calls
        tools_used
        estimated_tokens
        last_at
      }
      by_client {
        key
        name
        calls
        estimated_tokens
      }
      series {
        date
        calls
        estimated_tokens
      }
    }
  }
`;

export const AI_LIMIT_REQUESTS_TABLE = gql`
  query AiLimitRequestsTable($query: TableQueryInput) {
    aiLimitRequestsTable(query: $query) {
      total
      rows {
        id
        user_id
        user_name
        user_email
        scope
        key
        requested_usd
        reason
        app_name
        limit_usd
        used_usd
        status
        granted_usd
        grant_mode
        decision_note
        decided_by_name
        decided_at
        created_at
      }
    }
  }
`;

export const AI_LIMIT_SETTINGS = gql`
  query AiLimitSettings {
    aiLimitSettings {
      enabled
      period
      default_user_usd
      default_user_limit_tokens
      default_channel_usd
      exempt_tasks
      email_admins
      email_users
      alert_emails
      updated_by_name
      updated_at
      started_at
    }
    openAiTaskCatalogue {
      tasks {
        key
        label
        module
      }
    }
  }
`;

export const UPDATE_AI_LIMIT_SETTINGS = gql`
  mutation UpdateAiLimitSettings($input: AiLimitSettingsInput!) {
    updateAiLimitSettings(input: $input) {
      enabled
      period
    }
  }
`;

export const SET_AI_LIMIT = gql`
  mutation SetAiLimit($input: AiLimitInput!) {
    setAiLimit(input: $input) {
      ...AiAllowanceFields
    }
  }
  ${ALLOWANCE}
`;

export const ADD_AI_LIMIT_EXTRA = gql`
  mutation AddAiLimitExtra($scope: AiLimitScope!, $key: String!, $amount_usd: Float!, $note: String) {
    addAiLimitExtra(scope: $scope, key: $key, amount_usd: $amount_usd, note: $note) {
      ...AiAllowanceFields
    }
  }
  ${ALLOWANCE}
`;

export const SET_AI_LIMIT_BLOCKED = gql`
  mutation SetAiLimitBlocked($scope: AiLimitScope!, $key: String!, $blocked: Boolean!, $note: String) {
    setAiLimitBlocked(scope: $scope, key: $key, blocked: $blocked, note: $note) {
      ...AiAllowanceFields
    }
  }
  ${ALLOWANCE}
`;

export const RESET_AI_LIMIT = gql`
  mutation ResetAiLimit($scope: AiLimitScope!, $key: String!) {
    resetAiLimit(scope: $scope, key: $key) {
      ...AiAllowanceFields
    }
  }
  ${ALLOWANCE}
`;

export const DECIDE_AI_LIMIT_REQUEST = gql`
  mutation DecideAiLimitRequest($id: ID!, $input: AiLimitDecisionInput!) {
    decideAiLimitRequest(id: $id, input: $input) {
      request {
        id
        status
      }
      still_stopped
    }
  }
`;
