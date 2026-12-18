import { GraphQLError } from 'graphql';
import { isObjectIdOrHexString } from 'mongoose';
import { z } from 'zod';
import { issuesText } from '@utils/zod-issues';
import { SCHEDULE_DAYS, STRATEGIC_LIMITS, STRATEGIC_TYPES } from './strategic.constants';

/**
 * What a research may be asked for. The one check the console, the MCP tools
 * and a schedule all pass through, so none of them can start a research the
 * form would refuse.
 */

const objectId = z.string().refine((id) => isObjectIdOrHexString(id), 'must be a Duncit id');
const points = z.number().min(0).max(100).nullish();
const people = z.number().int().min(1).max(100_000).nullish();

export const strategicConfigSchema = z
  .object({
    radius_km: z.number().min(STRATEGIC_LIMITS.radiusKm.min).max(STRATEGIC_LIMITS.radiusKm.max).default(STRATEGIC_LIMITS.radiusKm.default),
    targets: z
      .array(z.enum(STRATEGIC_TYPES))
      .min(1, 'pick at least one of hosts, venues or communities')
      .transform((list) => STRATEGIC_TYPES.filter((type) => list.includes(type))),
    category_ids: z.array(objectId).max(20).default([]),
    keywords: z.string().trim().max(200).default(''),
    min_quality_score: points,
    min_compatibility_score: points,
    require_contact: z.boolean().default(false),
    require_events: z.boolean().default(false),
    min_capacity: people,
    max_capacity: people,
    max_price: z.number().min(0).max(10_000_000).nullish(),
    include_crm: z.boolean().default(true),
    include_new: z.boolean().default(true),
    include_onboarded: z.boolean().default(true),
  })
  .strict()
  .refine((value) => value.include_crm || value.include_new || value.include_onboarded, {
    message: 'pick at least one of CRM leads, new leads or onboarded partners',
    path: ['include_crm'],
  })
  .refine((value) => !value.min_capacity || !value.max_capacity || value.min_capacity <= value.max_capacity, {
    message: 'the largest capacity cannot be smaller than the smallest',
    path: ['max_capacity'],
  });

export type StrategicConfig = z.infer<typeof strategicConfigSchema> & {
  /** Set by "Refresh" on one result: only this entity is read again. */
  only_entity_id?: string | null;
};

export const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
export const notFound = (what: string) => new GraphQLError(`${what} not found`, { extensions: { code: 'NOT_FOUND' } });

export function checkedConfig(input: unknown): StrategicConfig {
  const parsed = strategicConfigSchema.safeParse(input);
  if (!parsed.success) throw badInput(issuesText(parsed.error));
  return parsed.data;
}

export function checkedScheduleDays(days: number): number {
  if (!(SCHEDULE_DAYS as readonly number[]).includes(days)) throw badInput(`Research can repeat every ${SCHEDULE_DAYS.join(', ')} days.`);
  return days;
}
