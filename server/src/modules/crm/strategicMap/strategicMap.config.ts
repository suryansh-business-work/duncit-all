import { isObjectIdOrHexString } from 'mongoose';
import { z } from 'zod';
import { badInput } from '@modules/crm/strategic/strategic.config';
import { issuesText } from '@utils/zod-issues';
import { MAP_LIMITS, NEARBY_TYPES } from './strategicMap.constants';

/** What a mapping and its settings may be asked for: the one check the console, the CRM app and MCP all pass through. */

const { radiusKm, everyDays } = MAP_LIMITS;
const radius = z.number().min(radiusKm.min).max(radiusKm.max);
const target = z.number().int().min(MAP_LIMITS.target.min).max(MAP_LIMITS.target.max);
const objectId = z.string().refine((id) => isObjectIdOrHexString(id), 'must be a Duncit id');

const findSchema = z
  .object({
    anchor_id: objectId,
    centre_key: z.string().trim().min(1).max(80).nullish(),
    radius_km: radius.nullish(),
    types: z
      .array(z.enum(NEARBY_TYPES))
      .min(1, 'pick at least one of hosts, venues, creators or communities')
      .transform((list) => NEARBY_TYPES.filter((type) => list.includes(type)))
      .nullish(),
    category_ids: z.array(objectId).max(MAP_LIMITS.categories).nullish(),
  })
  .strict();

const settingsSchema = z
  .object({
    auto_refresh: z.boolean(),
    every_days: z.number().int().min(everyDays.min).max(everyDays.max),
    run_time: z.string().refine((time) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time), 'must be a time like 06:00'),
    default_radius_km: radius,
    // Optional so a client from before the benchmark keeps saving: left out, the saved target stays.
    target_hosts: target.nullish(),
    target_venues: target.nullish(),
    target_users: target.nullish(),
  })
  .strict();

export type FindRequest = z.infer<typeof findSchema>;
export type MapSettingsInput = z.infer<typeof settingsSchema>;

function checked<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw badInput(issuesText(parsed.error));
  return parsed.data;
}

export const checkedFind = (input: unknown): FindRequest => checked(findSchema, input);
export const checkedSettings = (input: unknown): MapSettingsInput => checked(settingsSchema, input);
