import { GraphQLError } from 'graphql';
import type { z } from 'zod';
import { fieldPath } from '@utils/zod-fields';

/** The value, or a refusal that names every field that is wrong and why, so a person or an agent knows what to ask for. */
export async function checked<T>(schema: z.ZodType<T>, data: unknown): Promise<T> {
  const result = await schema.safeParseAsync(data);
  if (result.success) return result.data;
  const errors = result.error.issues.map(({ path, message }) => (path.length > 0 ? `${fieldPath(path)}: ${message}` : message));
  throw new GraphQLError(errors.join(' '), { extensions: { code: 'BAD_USER_INPUT', errors } });
}
