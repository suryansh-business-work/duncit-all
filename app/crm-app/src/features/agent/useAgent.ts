import type { ResultOf } from '@graphql-typed-document-node/core';

import { CrmAppAgentAvailabilityDocument, CrmAppAgentChatDocument } from '@/graphql/agent';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { gqlRequest } from '@/services/graphql.client';
import { useChatTurns } from './useChatTurns';

type AgentReply = ResultOf<typeof CrmAppAgentChatDocument>['agentChat'];
export type AgentResultItem = AgentReply['items'][number];

const NO_VARS = {};
/**
 * A run books venue slots and covers for up to ten pods before it answers. Cut
 * off at the usual timeout it would look failed while it goes on creating, and
 * asking again would make them twice.
 */
const RUN_TIMEOUT_MS = 180_000;

/**
 * A conversation with the Agent, and whether it can answer and act here. Both
 * are taken as yes until the server has said otherwise, as in the portal: a
 * failed look-up must not hide a feature that works.
 */
export function useAgent() {
  const availability = useGqlQuery(CrmAppAgentAvailabilityDocument, NO_VARS);
  const chat = useChatTurns('AGENT', async (message, history) => {
    const { agentChat } = await gqlRequest(
      CrmAppAgentChatDocument,
      { input: { message, history } },
      { timeoutMs: RUN_TIMEOUT_MS },
    );
    return agentChat;
  });
  const state = availability.data?.agentAvailability;
  return {
    ...chat,
    isAvailable: state?.is_available ?? true,
    canAct: state?.can_act ?? true,
  };
}
