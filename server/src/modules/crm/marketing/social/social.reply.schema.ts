import gql from 'graphql-tag';

/** How a marketer asks the AI to write into a chat. Enum bodies are spelled out so codegen can read them. */
export const socialReplyTypeDefs = gql`
  "What an AI reply goes by: the chat itself, or a prompt the marketer writes."
  enum SocialReplyBasis {
    HISTORY
    PROMPT
  }

  "The language an AI reply is written in. AUTO is the one the person writes in."
  enum SocialReplyLanguage {
    AUTO
    ENGLISH
    HINDI
    HINGLISH
    BENGALI
    GUJARATI
    KANNADA
    MALAYALAM
    MARATHI
    ODIA
    PUNJABI
    TAMIL
    TELUGU
    URDU
  }

  type SocialReplyOptions {
    basis: SocialReplyBasis!
    "What the marketer asked for; empty when it goes by the chat history."
    prompt: String!
    language: SocialReplyLanguage!
  }

  "How to write a reply. The same for a suggestion and for a chat's auto-reply."
  input SocialReplyOptionsInput {
    "HISTORY answers what the person wrote. PROMPT writes what prompt asks for, with the chat as context."
    basis: SocialReplyBasis!
    "PROMPT only, 3 to 1,000 characters: what the reply should say. One that tries to change the AI's rules or asks for private data is refused with BAD_USER_INPUT."
    prompt: String
    "AUTO writes in the language the person writes in."
    language: SocialReplyLanguage!
  }

  extend type SocialReplySuggestion {
    "The language it was written in; null when none was picked and the messages do not say."
    language: SocialReplyLanguage
    "What the draft left for a person to fill in, as it is written in text, such as [event date]. Ask for each one: text is refused until they are filled in."
    placeholders: [String!]!
  }

  extend type SocialConversationThread {
    "The language the person writes in, read from their latest messages; null when they do not say. What AUTO uses."
    detected_language: SocialReplyLanguage
  }
`;
