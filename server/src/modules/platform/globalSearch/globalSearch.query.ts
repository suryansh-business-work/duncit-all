import { GraphQLError } from 'graphql';
import { DEFAULT_PER_GROUP, MAX_PER_GROUP, MAX_QUERY_CHARS, MIN_QUERY_CHARS } from './globalSearch.constants';

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

// eslint-disable-next-line no-control-regex -- control characters are exactly what is being stripped
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;
const SPACES = /\s+/g;

/**
 * What the person typed, made safe to search: control characters out, runs of
 * spaces folded into one. Too short or too long is refused with a message the
 * search box can show, rather than answered with a silent empty page.
 */
export function cleanSearchText(raw: string | null | undefined): string {
  const text = (raw ?? '').replace(CONTROL_CHARS, ' ').replace(SPACES, ' ').trim();
  if (text.length < MIN_QUERY_CHARS) throw badInput(`Type at least ${MIN_QUERY_CHARS} characters to search`);
  if (text.length > MAX_QUERY_CHARS) throw badInput(`Keep the search under ${MAX_QUERY_CHARS} characters`);
  return text;
}

/** How many results per kind of record: the default when absent, else clamped to 1..MAX. */
export function clampPerGroup(raw: number | null | undefined): number {
  if (raw == null || !Number.isFinite(raw)) return DEFAULT_PER_GROUP;
  return Math.min(MAX_PER_GROUP, Math.max(1, Math.trunc(raw)));
}
