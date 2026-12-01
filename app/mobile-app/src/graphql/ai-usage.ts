import { gql } from '@/generated/graphql';

/** The member's own AI usage — the same operations and fields as mWeb's ai-usage-page/queries.ts. */

export const MobileMyAiUsageDocument = gql(`
  query MobileMyAiUsage {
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

/** Whether an admin switched AI off for the member or this app. */
export const MobileMyAiSwitchedOffDocument = gql(`
  query MobileMyAiSwitchedOff {
    myAiSwitchedOff
  }
`);

export const MobileRequestMoreAiUsageDocument = gql(`
  mutation MobileRequestMoreAiUsage($input: AiLimitRequestInput!) {
    requestMoreAiUsage(input: $input) {
      id
    }
  }
`);
