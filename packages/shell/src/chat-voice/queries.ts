import { gql, type TypedDocumentNode } from '@apollo/client';
import type { ChatAudioText, MutationTranscribeChatAudioArgs } from '@duncit/gql-types';

/** The accuracy check behind every portal chat microphone (Live + accuracy check mode). */
export const TRANSCRIBE_CHAT_AUDIO: TypedDocumentNode<{ transcribeChatAudio: Pick<ChatAudioText, 'text'> }, MutationTranscribeChatAudioArgs> = gql`
  mutation TranscribeChatAudio($input: ChatAudioInput!) {
    transcribeChatAudio(input: $input) {
      text
    }
  }
`;
