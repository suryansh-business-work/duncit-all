import { useState } from 'react';
import { isNewerChatLine } from '@duncit/utils';

/** Which lines arrived after the room opened, so only those animate in. mWeb twin: useFreshLines. */
export function useFreshLines(
  messages: readonly { createdAt: string }[],
  isLoading: boolean,
): (createdAt: string) => boolean {
  const [since, setSince] = useState<string | null>(null);
  if (since === null && !isLoading) {
    setSince(messages.at(-1)?.createdAt ?? new Date(0).toISOString());
  }
  return (createdAt) => isNewerChatLine(createdAt, since);
}
