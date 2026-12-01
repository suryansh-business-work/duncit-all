import { GraphQLError } from 'graphql';
import { PLACEHOLDERS_IN_TEXT } from '@utils/regex';

/**
 * What an AI draft leaves for a person to fill in, such as `[event date]`. A
 * message that still has one would reach the person as it is, so it is refused
 * until it is filled in, or until whoever sends it says the brackets are meant.
 */

/** Every blank in a text, as it is written, each once, in order. */
export const blanksIn = (text: string): string[] => [...new Set([...text.matchAll(PLACEHOLDERS_IN_TEXT)].map(([blank]) => blank))];

/** Refuse a text with something left to fill in. `allowed` is the sender saying it is meant. */
export function assertFilled(text: string | null | undefined, allowed: boolean | null | undefined): void {
  const blanks = allowed ? [] : blanksIn(text ?? '');
  if (blanks.length === 0) return;
  throw new GraphQLError(`Fill in ${blanks.join(', ')} before sending.`, { extensions: { code: 'BAD_USER_INPUT', reason: 'PLACEHOLDERS', placeholders: blanks } });
}
