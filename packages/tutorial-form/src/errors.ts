import { firstGraphQLError } from '@duncit/utils';

const SELF_EXPLAINING = new Set(['BAD_USER_INPUT', 'CONFLICT']);

/** The field messages a schema refusal carries, under the bare "Validation failed". */
const fieldMessages = (errors: unknown): string =>
  Array.isArray(errors) ? errors.filter((item) => typeof item === 'string').join(' ') : '';

/**
 * A refused write (a bad link, a duplicate topic key, a topic still in use, a
 * video over the limits) explains itself; anything else gets the console's own
 * sentence rather than a transport message.
 */
export function saveErrorMessage(cause: unknown, fallback: string): string {
  const gqlError = firstGraphQLError(cause);
  const code = gqlError?.extensions?.code;
  if (typeof code === 'string' && SELF_EXPLAINING.has(code) && gqlError?.message) {
    return fieldMessages(gqlError.extensions?.errors) || gqlError.message;
  }
  return fallback;
}
