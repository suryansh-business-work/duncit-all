import { CombinedGraphQLErrors } from '@apollo/client/errors';

/**
 * What a refused survey call tells the user. The server's own reasons when it
 * refused the input ("Add at least one question before publishing", the Zod
 * messages of a rejected save) — those are written for people — and otherwise
 * the screen's localized sentence, never a raw transport message.
 */
export function surveyErrorMessage(cause: unknown, fallback: string): string {
  if (!CombinedGraphQLErrors.is(cause)) return fallback;
  const reasons = cause.errors.flatMap(({ message, extensions }) => {
    const listed = extensions?.errors;
    if (Array.isArray(listed)) return listed.filter((reason): reason is string => typeof reason === 'string');
    return extensions?.code === 'BAD_USER_INPUT' ? [message] : [];
  });
  return reasons.length ? reasons.join(' ') : fallback;
}
