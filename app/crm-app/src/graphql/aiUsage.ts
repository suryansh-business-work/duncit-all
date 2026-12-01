import { gql } from '@/generated/graphql';

/** The signed-in person's own AI usage — the operations the CRM portal's Profile › AI usage sends. */

export const CrmAppMyAiUsageDocument = gql(`
  query CrmAppMyAiUsage {
    myAiUsage {
      enabled
      period
      resets_at
      limit_usd
      limit_tokens
      bonus_usd
      used_usd
      used_tokens
      calls
      percent
      state
      can_use
      stopped_by
      stopped_name
      by_feature {
        key
        name
        calls
        total_tokens
        cost_usd
      }
      by_app {
        key
        name
        calls
        total_tokens
        cost_usd
      }
      by_device {
        key
        name
        calls
        total_tokens
        cost_usd
      }
      subscription_calls
      pending_request {
        id
        requested_usd
        reason
        status
        granted_usd
        decision_note
        created_at
      }
      requests {
        id
        requested_usd
        reason
        status
        granted_usd
        decision_note
        created_at
      }
    }
  }
`);

export const CrmAppRequestMoreAiUsageDocument = gql(`
  mutation CrmAppRequestMoreAiUsage($input: AiLimitRequestInput!) {
    requestMoreAiUsage(input: $input) {
      id
    }
  }
`);
