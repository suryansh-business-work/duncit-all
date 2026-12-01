import { gql } from '@/generated/graphql';

/** The Agent every console offers: whether it can answer, and whether this person may have it create things. */
export const CrmAppAgentAvailabilityDocument = gql(`
  query CrmAppAgentAvailability {
    agentAvailability { is_available can_act max_batch }
  }
`);

export const CrmAppAgentChatDocument = gql(`
  mutation CrmAppAgentChat($input: AgentChatInput!) {
    agentChat(input: $input) {
      answer
      items { kind ok ref title detail when }
    }
  }
`);

/** Ask Bot: the bots the server offers, and one question to one of them. */
export const CrmAppAskBotsDocument = gql(`
  query CrmAppAskBots {
    askBots { key is_available unavailable_reason }
  }
`);

export const CrmAppAskBotChatDocument = gql(`
  mutation CrmAppAskBotChat($input: AskBotChatInput!) {
    askBotChat(input: $input) {
      answer
      links { surface_key surface_name label path url has_access }
      followups
    }
  }
`);
