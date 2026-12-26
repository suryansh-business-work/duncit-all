import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { BOOST_GOALS } from './boost.types';

export const BOOST_LIMITS = { maxDays: 30, minAge: 18, maxAge: 65, maxCities: 25 } as const;

const age = z.number().int().min(BOOST_LIMITS.minAge).max(BOOST_LIMITS.maxAge);
const city = z.object({ key: z.string().trim().min(1), name: z.string().trim().max(120), region: z.string().trim().max(120).default('') });

const boostInput = z
  .object({
    request_id: z.string().trim().min(8).max(64),
    account_id: z.string().trim().min(1),
    media_id: z.string().trim().min(1).max(64),
    goal: z.enum(BOOST_GOALS),
    link_url: z.union([z.literal(''), z.url().startsWith('https://').max(500)]).default(''),
    daily_budget: z.number().int().positive(),
    total_budget: z.number().int().positive().nullish(),
    budget_key: z.string().trim().max(100).nullish(),
    budget_limit: z.number().int().positive().nullish(),
    days: z.number().int().min(1).max(BOOST_LIMITS.maxDays),
    cities: z.array(city).min(1).max(BOOST_LIMITS.maxCities),
    age_min: age,
    age_max: age,
  })
  .refine((v) => v.age_min <= v.age_max, { path: ['age_max'], message: 'must not be below the youngest age' })
  .refine((v) => !v.total_budget || v.total_budget <= v.daily_budget * v.days, { path: ['total_budget'], message: 'must not be more than the daily budget for all its days' })
  .refine((v) => Boolean(v.budget_key) === Boolean(v.budget_limit), { path: ['budget_limit'], message: 'a shared budget needs both its key and its limit' })
  .refine((v) => v.goal !== 'TRAFFIC' || v.link_url !== '', { path: ['link_url'], message: 'a link is needed to bring visits' });

export type BoostInput = z.infer<typeof boostInput>;

export function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

export function parsedBoost(input: unknown): BoostInput {
  const parsed = boostInput.safeParse(input);
  if (parsed.success) return parsed.data;
  const [issue] = parsed.error.issues;
  return badInput(`${issue.path.join('.') || 'boost'}: ${issue.message}`);
}
