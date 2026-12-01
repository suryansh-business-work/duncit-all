import { gql, type TypedDocumentNode } from '@apollo/client';
import type { AiUsageRequestInput, MyAiUsageView } from '@duncit/utils';

/** The signed-in person's own AI usage. */
export const MY_AI_USAGE: TypedDocumentNode<{ myAiUsage: MyAiUsageView }> = gql`
  query MyAiUsage {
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
`;

/** Whether an admin switched AI off for the signed-in person or the app they are in. */
export const MY_AI_SWITCHED_OFF: TypedDocumentNode<{ myAiSwitchedOff: boolean }> = gql`
  query MyAiSwitchedOff {
    myAiSwitchedOff
  }
`;

/** Asking the admins for more. */
export const REQUEST_MORE_AI_USAGE: TypedDocumentNode<{ requestMoreAiUsage: { id: string } }, { input: AiUsageRequestInput }> = gql`
  mutation RequestMoreAiUsage($input: AiLimitRequestInput!) {
    requestMoreAiUsage(input: $input) {
      id
    }
  }
`;
