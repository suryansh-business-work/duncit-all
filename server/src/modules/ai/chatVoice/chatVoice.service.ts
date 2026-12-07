import { GraphQLError } from 'graphql';
import { HARD_LIMITS } from '@modules/ai/askDuncit/askDuncit.constants';
import { isAcceptedAudio, transcribe } from '@modules/ai/askDuncit/voice/askDuncit.voice';
import { allowMinute } from '@modules/ai/intel/chat/intel.limits';

/**
 * The accuracy check behind every staff portal chat microphone: the recording
 * the browser kept while the words appeared live is read once more, on the
 * self-hosted engine first and OpenAI where it is off — the same reader Ask
 * Duncit and Duncit Intel use, counted under its own AI Features switch.
 */

/** Readings one person may ask for in a minute: a chat is spoken into, not streamed through. */
export const CHAT_VOICE_PER_MINUTE = 12;
/** Base64 grows the recording by a third; anything longer than this cannot be a recording the reader takes. */
const MAX_BASE64 = Math.ceil((HARD_LIMITS.maxAudioBytes * 4) / 3) + 4;
const LANGUAGE = /^[a-z]{2}(?:-[A-Z]{2})?$/;

export interface ChatAudioInput {
  audio_base64: string;
  mime: string;
  language?: string | null;
}

const refuse = (message: string, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

/** What the reader answers when it cannot hear the recording, as the person reads it. */
const FAILURES: Record<string, string> = {
  DISABLED: 'Voice input is switched off for portal chats.',
  LIMIT_REACHED: 'Your AI usage is switched off or used up.',
  NOT_CONFIGURED: 'Voice input is not set up yet.',
  TOO_LARGE: 'The recording is too long.',
  EMPTY: 'Nothing was heard in the recording.',
  UPSTREAM: 'The voice reader did not answer. Try again.',
};

export async function transcribeChatAudio(input: ChatAudioInput, userId: string): Promise<{ text: string }> {
  const mime = input.mime.trim();
  if (!isAcceptedAudio(mime)) throw refuse('That recording is not audio the reader takes.');
  if (input.audio_base64.length === 0 || input.audio_base64.length > MAX_BASE64) throw refuse('The recording is empty or too long.');
  const language = input.language?.trim() ?? '';
  if (language && !LANGUAGE.test(language)) throw refuse('The language must look like "hi" or "en-IN".');
  if (!allowMinute(`chat-voice:${userId}`, CHAT_VOICE_PER_MINUTE)) throw refuse('Too many voice messages. Wait a minute.', 'RATE_LIMITED');
  const audio = Buffer.from(input.audio_base64, 'base64');
  const out = await transcribe(audio, mime, { model: '', userId, task: 'chat.transcribe', language: language ? language.slice(0, 2) : undefined });
  if (!out.ok) throw refuse(FAILURES[out.code] ?? out.message, out.code);
  return { text: out.value };
}
