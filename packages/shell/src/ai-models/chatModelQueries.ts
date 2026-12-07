import { gql, type TypedDocumentNode } from '@apollo/client';
import type { AiChatModel, AiChatProviderOptions, QueryAiChatModelProvidersArgs } from '@duncit/gql-types';

export type ChatModelOption = Pick<AiChatModel, 'id' | 'label' | 'efforts' | 'default_effort'>;
export type ChatProviderOption = Pick<AiChatProviderOptions, 'provider' | 'label' | 'configured' | 'default_model' | 'error'> & { models: ChatModelOption[] };

/** What a chat's model picker offers: providers first, then each one's live models and their efforts. */
export const AI_CHAT_MODEL_PROVIDERS: TypedDocumentNode<{ aiChatModelProviders: ChatProviderOption[] }, QueryAiChatModelProvidersArgs> = gql`
  query AiChatModelProviders($kind: OpenAiModelKind) {
    aiChatModelProviders(kind: $kind) {
      provider
      label
      configured
      default_model
      error
      models {
        id
        label
        efforts
        default_effort
      }
    }
  }
`;
