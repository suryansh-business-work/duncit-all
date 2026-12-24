import type { KeyboardEvent } from 'react';
import { firstGraphQLError } from '@duncit/utils';
import type { ChatLine, LearningAiMessage, LearningAiSource } from './types';

/** How the server refused a question, in the few ways a person can act on. */
export type AskFailureKind = 'rate' | 'limit' | 'unavailable' | 'access' | 'invalid' | 'generic';

export interface AskFailure {
  kind: AskFailureKind;
  /** The server's own words; shown only for `limit`, whose message names the limit met. */
  message: string;
  /** For `rate`: whole minutes until another question is taken (at least 1). */
  minutes: number;
}

const KIND_OF_CODE = new Map<string, AskFailureKind>([
  ['RATE_LIMITED', 'rate'],
  ['AI_LIMIT_REACHED', 'limit'],
  ['AI_FEATURE_DISABLED', 'unavailable'],
  ['AI_NOT_CONFIGURED', 'unavailable'],
  ['FORBIDDEN', 'access'],
  ['UNAUTHENTICATED', 'access'],
  ['NOT_FOUND', 'access'],
  ['BAD_USER_INPUT', 'invalid'],
]);

/** What a refused or failed question means for the person; anything unknown is a try-again. */
export function failureOf(error: unknown): AskFailure {
  const first = firstGraphQLError(error);
  const extensions = first?.extensions ?? {};
  const code = extensions.code;
  const wait = extensions.retry_after_s;
  return {
    kind: (typeof code === 'string' && KIND_OF_CODE.get(code)) || 'generic',
    message: first?.message ?? '',
    minutes: typeof wait === 'number' && wait > 0 ? Math.ceil(wait / 60) : 1,
  };
}

/** Only a failure that may pass on its own is offered a "Try again". */
export const isRetryable = (failure: AskFailure): boolean => failure.kind === 'generic';

/** How many different videos the watched sources come from. */
export const watchedVideoCount = (sources: readonly LearningAiSource[]): number =>
  new Set(sources.filter((source) => source.watched).map((source) => source.tutorial_id)).size;

/** The answer leans on a video the person has not watched. */
export const leansOnUnwatched = (line: Pick<LearningAiMessage, 'sources' | 'used_watched_only'>): boolean =>
  line.sources.length > 0 && !line.used_watched_only;

/** Enter sends; Shift+Enter is a new line; Enter that ends an IME composition (Hindi, Hinglish) is not a send. */
export const isSendKey = (event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'nativeEvent'>): boolean =>
  event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing;

/** The line a question is shown as: while it is answered, and once it is part of the chat. */
export const userLine = (id: string, content: string): ChatLine => ({ id, role: 'user', content, sources: [], follow_ups: [], used_watched_only: true });

/** The follow-up questions of the last answer in the chat, which are offered as one-tap chips. */
export function lastFollowUps(lines: readonly ChatLine[]): string[] {
  const last = lines.at(-1);
  return last?.role === 'assistant' ? last.follow_ups : [];
}
