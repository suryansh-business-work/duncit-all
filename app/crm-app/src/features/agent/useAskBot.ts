import type { ResultOf } from '@graphql-typed-document-node/core';

import { CrmAppAskBotChatDocument } from '@/graphql/agent';
import { gqlRequest } from '@/services/graphql.client';
import { useChatTurns } from './useChatTurns';

type AskBotReply = ResultOf<typeof CrmAppAskBotChatDocument>['askBotChat'];
export type AskBotLink = AskBotReply['links'][number];

/** The bot reads the whole navigation map before it answers: longer than a request usually may take. */
const ANSWER_TIMEOUT_MS = 60_000;

/** A conversation with one bot. The follow-up questions are the newest answer's only. */
export function useAskBot(botKey: string) {
  const chat = useChatTurns('BOT', async (message, history) => {
    const { askBotChat } = await gqlRequest(
      CrmAppAskBotChatDocument,
      { input: { bot_key: botKey, message, history } },
      { timeoutMs: ANSWER_TIMEOUT_MS },
    );
    return askBotChat;
  });
  return { ...chat, followups: chat.turns.at(-1)?.reply?.followups ?? [] };
}
