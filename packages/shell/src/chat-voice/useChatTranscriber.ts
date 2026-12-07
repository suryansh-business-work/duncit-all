import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { TRANSCRIBE_CHAT_AUDIO } from './queries';

/** A recording as base64, without the `data:…;base64,` lead a data URL carries. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('The recording could not be read.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * How a portal chat's recording is read again on the server: one GraphQL
 * call, so it carries the console's sign-in and is counted as its app's AI.
 * Resolves to the words, or null when nothing was heard; a failure is thrown.
 */
export function useChatTranscriber(language: string): (audio: Blob) => Promise<string | null> {
  const [transcribe] = useMutation(TRANSCRIBE_CHAT_AUDIO);
  return useCallback(
    async (audio: Blob) => {
      const audio_base64 = await blobToBase64(audio);
      const { data } = await transcribe({ variables: { input: { audio_base64, mime: audio.type || 'audio/webm', language } } });
      const text = data?.transcribeChatAudio.text.trim() ?? '';
      return text || null;
    },
    [transcribe, language]
  );
}
