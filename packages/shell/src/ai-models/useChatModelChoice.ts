import { useCallback, useState } from 'react';
import type { AiChatProvider } from '@duncit/gql-types';

/** A chat's pick: '' model is the provider's default, '' effort is the model's own. */
export interface ChatModelChoice {
  provider: AiChatProvider;
  model: string;
  effort: string;
}

export const DEFAULT_CHAT_MODEL_CHOICE: ChatModelChoice = { provider: 'ANTHROPIC', model: '', effort: '' };
const PROVIDERS: readonly string[] = ['ANTHROPIC', 'OPENAI'];

/** A stored pick, or the default when it is missing or not one this version understands. */
export function readChoice(raw: string | null): ChatModelChoice {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const value = parsed as Partial<ChatModelChoice> | null;
    if (!value || !PROVIDERS.includes(String(value.provider))) return DEFAULT_CHAT_MODEL_CHOICE;
    return {
      provider: value.provider as AiChatProvider,
      model: typeof value.model === 'string' ? value.model : '',
      effort: typeof value.effort === 'string' ? value.effort : '',
    };
  } catch {
    return DEFAULT_CHAT_MODEL_CHOICE;
  }
}

function load(key: string): ChatModelChoice {
  try {
    return readChoice(globalThis.localStorage.getItem(key));
  } catch {
    return DEFAULT_CHAT_MODEL_CHOICE;
  }
}

/**
 * The model a chat answers with, remembered on this browser under `storageKey`
 * so the studio opens on the last pick. Starts on Anthropic's default model.
 */
export function useChatModelChoice(storageKey: string): [ChatModelChoice, (next: ChatModelChoice) => void] {
  const [choice, setChoice] = useState<ChatModelChoice>(() => load(storageKey));
  const change = useCallback(
    (next: ChatModelChoice) => {
      setChoice(next);
      try {
        globalThis.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* storage unavailable: the pick lasts for this visit only */
      }
    },
    [storageKey]
  );
  return [choice, change];
}
