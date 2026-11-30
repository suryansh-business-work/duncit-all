import { GraphQLError } from 'graphql';
import type { ZodError } from 'zod';

/**
 * The refusals the Media Library and Banners give. Every message names the
 * field it is about ("url: …", "design_json.layers.3.size: …"), so a person
 * filling the form and an AI client calling the tool both know exactly which
 * value to change — nothing was saved.
 */
export const badField = (field: string, message: string) =>
  new GraphQLError(`${field}: ${message}`, { extensions: { code: 'BAD_USER_INPUT', field } });

export const notFound = (message: string) => new GraphQLError(message, { extensions: { code: 'NOT_FOUND' } });

/** Every issue of a failed parse as one refusal, each line `path: message` under `prefix`. */
export function invalidInput(error: ZodError, prefix = ''): GraphQLError {
  const paths = error.issues.map((issue) => [prefix, ...issue.path.map(String)].filter(Boolean).join('.'));
  const lines = error.issues.map((issue, i) => (paths[i] ? `${paths[i]}: ${issue.message}` : issue.message));
  // A failed parse always has an issue; the first one is the field a form focuses.
  return new GraphQLError(lines.join('\n'), { extensions: { code: 'BAD_USER_INPUT', field: paths[0] } });
}
