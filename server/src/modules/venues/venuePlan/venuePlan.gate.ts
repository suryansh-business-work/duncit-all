import { AsyncLocalStorage } from 'node:async_hooks';
import { GraphQLError } from 'graphql';
import { PLAN_REQUIRED, VENUE_PLAN_NAMES, planFeatures, planForFeature } from './venuePlan.constants';
import { runningTerm } from './venuePlan.math';
import { VenuePlanHoldingModel, type IVenuePlanHolding } from './venuePlan.model';

/** Whether the plan a venue has paid for covers a feature. A feature no plan sells is never locked. */
export async function venuePlanIncludes(venueId: string, flag: string, now = new Date()): Promise<boolean> {
  if (!planForFeature(flag)) return true;
  const held = await VenuePlanHoldingModel.findOne({ venue_id: venueId }).lean<IVenuePlanHolding>();
  return planFeatures(runningTerm(held, now)?.plan ?? 'FREE').includes(flag);
}

/** Whether the plan of any of these venues covers a feature, in one read however many there are. No venue, no feature. */
export async function anyVenuePlanIncludes(venueIds: readonly string[], flag: string, now = new Date()): Promise<boolean> {
  if (venueIds.length === 0) return false;
  if (!planForFeature(flag)) return true;
  const held = await VenuePlanHoldingModel.find({ venue_id: { $in: venueIds } }).lean<IVenuePlanHolding[]>();
  return held.some((each) => planFeatures(runningTerm(each, now)?.plan ?? 'FREE').includes(flag));
}

/** Refuse a feature outside the venue's plan, naming the plan that has it so the screen can offer it. */
export async function assertVenuePlan(venueId: string, flag: string): Promise<void> {
  const plan = planForFeature(flag);
  if (!plan || (await venuePlanIncludes(venueId, flag))) return;
  throw new GraphQLError(`This is part of the ${VENUE_PLAN_NAMES[plan]} plan`, { extensions: { code: PLAN_REQUIRED, flag, plan } });
}

type RootField = (...args: never[]) => unknown;

/** The feature the running root field needs the venue's plan to have. */
const needed = new AsyncLocalStorage<string>();

/**
 * Marks which root fields need the venue's plan to have a feature, as
 * { flag: [field] }. The venue is often known only once a bill or a camera is
 * read, so the check itself runs where every Venue Smart call learns its venue
 * and its caller (venueDevice.actor), after the caller is let in: nobody
 * learns the plan of a venue that is not theirs.
 *
 * List only what starts new work. A plan that ends in the middle of a service
 * must still let the venue take the money on an open bill, refund it, close
 * the drawer, read its own records and remove what it added.
 */
export function planResolvers<T extends { Query: object; Mutation: object }>(map: T, fieldsByFlag: Readonly<Record<string, readonly string[]>>): T {
  const flagOf = new Map(Object.entries(fieldsByFlag).flatMap(([flag, fields]) => fields.map((field) => [field, flag] as const)));
  const mark = (root: object) =>
    Object.fromEntries(
      Object.entries(root as Record<string, RootField>).map(([field, resolve]) => {
        const flag = flagOf.get(field);
        return [field, flag ? (...args: never[]) => needed.run(flag, () => resolve(...args)) : resolve];
      })
    );
  return { ...map, Query: mark(map.Query), Mutation: mark(map.Mutation) };
}

/** Refuse when the running root field needs a feature the venue's plan does not have. */
export async function assertPlanForCall(venueId: string): Promise<void> {
  const flag = needed.getStore();
  if (flag) await assertVenuePlan(venueId, flag);
}
