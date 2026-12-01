import { GraphQLError } from 'graphql';
import { OBJECT_ID } from './simulator.constants';

/** The module's refusals, each with the code a client can act on. */

const error = (message: string, code: string, extra: Record<string, unknown> = {}) => new GraphQLError(message, { extensions: { code, ...extra } });

export const notFound = (what: string) => error(`That ${what} no longer exists.`, 'NOT_FOUND');
export const badInput = (message: string, field?: string) => error(message, 'BAD_USER_INPUT', field ? { field } : {});
export const conflict = (message: string, reason?: string) => error(message, 'CONFLICT', reason ? { reason } : {});
export const forbidden = (message: string, reason?: string) => error(message, 'FORBIDDEN', reason ? { reason } : {});

/** An id that names something, or the same answer as one that names nothing. */
export function idOrNotFound(id: string, what: string): string {
  if (!OBJECT_ID.test(id)) throw notFound(what);
  return id;
}
