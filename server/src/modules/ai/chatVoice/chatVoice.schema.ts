export const chatVoiceTypeDefs = /* GraphQL */ `
  "A recording made in a staff portal chat, for the accuracy check."
  input ChatAudioInput {
    "The recording, base64. At most 10 MB of audio."
    audio_base64: String!
    "Its audio type, e.g. audio/webm."
    mime: String!
    "The language spoken, e.g. hi or en-IN; the reader guesses when empty."
    language: String
  }

  "What was heard in a chat recording."
  type ChatAudioText {
    text: String!
  }

  extend type Mutation {
    "Reads a staff portal chat recording again as text (the Live + accuracy check microphone mode). Rate-limited per person."
    transcribeChatAudio(input: ChatAudioInput!): ChatAudioText!
  }
`;
