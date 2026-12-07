export const chatModelTypeDefs = /* GraphQL */ `
  "An AI provider a chat's model picker offers."
  enum AiChatProvider {
    ANTHROPIC
    OPENAI
  }

  "One model a chat can be answered by."
  type AiChatModel {
    "The provider's own model id, exactly as a chat sends it."
    id: ID!
    "The provider's name for it."
    label: String!
    "The efforts it accepts, least to most. Empty when it takes none."
    efforts: [String!]!
    "What the provider uses when no effort is sent; empty when it does not say."
    default_effort: String!
  }

  "One provider and the models it offers right now."
  type AiChatProviderOptions {
    provider: AiChatProvider!
    label: String!
    "False when the provider's API key is not set in the Tech portal."
    configured: Boolean!
    "The model a chat starts on when nothing is picked."
    default_model: String!
    models: [AiChatModel!]!
    "Why the list could not be read; empty when it was."
    error: String!
  }

  extend type Query {
    "What a chat's model picker offers: Anthropic's live model list and the OpenAI models switched on in the Tech portal, each with the efforts it accepts."
    aiChatModelProviders(kind: OpenAiModelKind = CHAT): [AiChatProviderOptions!]!
  }
`;
