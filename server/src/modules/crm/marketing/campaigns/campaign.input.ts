import { GraphQLError } from 'graphql';
import { z } from 'zod';

/** What every channel reads its input with, and refuses it with. */

/** Refused, and said on the field it is about. */
export const bad = (message: string, field?: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', ...(field ? { field } : {}) } });

export const notFound = () => new GraphQLError('Campaign not found', { extensions: { code: 'NOT_FOUND' } });

/** A line of text that may be left out. */
export const line = (max: number) => z.string().trim().max(max).nullish().transform((value) => value ?? '');

/** A switch that may be left out. */
export const flag = (otherwise: boolean) => z.boolean().nullish().transform((value) => value ?? otherwise);
