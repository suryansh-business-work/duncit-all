import { GraphQLError } from 'graphql';
import { EngagementSettingsModel, type IEngagementSettings } from './partnerEngagement.model';

/** 1–365 whole days. */
export const INACTIVE_DAYS_BOUNDS = { min: 1, max: 365, fallback: 30 } as const;
const DAY_MS = 86_400_000;
const SINGLETON = { singleton_key: 'engagement' };

export interface EngagementSettingsInput {
  inactive_after_days?: number | null;
  highlight_inactive?: boolean | null;
}

export interface EngagementSettingsPublic {
  inactive_after_days: number;
  highlight_inactive: boolean;
  updated_at: string | null;
}

/** A stored value outside the bounds (an old or hand-edited row) reads as the default. */
export function clampInactiveDays(value: unknown): number {
  const n = Number(value);
  const { min, max, fallback } = INACTIVE_DAYS_BOUNDS;
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

/** The moment before which a partner's last activity makes them inactive. */
export function inactiveCutoff(days: number, now: Date = new Date()): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

const toPublic = (doc: IEngagementSettings): EngagementSettingsPublic => ({
  inactive_after_days: clampInactiveDays(doc.inactive_after_days),
  highlight_inactive: doc.highlight_inactive !== false,
  // Every write here is an upsert with timestamps on, so the stamp is always there.
  updated_at: doc.updated_at.toISOString(),
});

function bad(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field: 'inactive_after_days' } });
}

export const engagementSettingsService = {
  /** The singleton, created with defaults the first time it is asked for. */
  async get(): Promise<IEngagementSettings> {
    return EngagementSettingsModel.findOneAndUpdate(SINGLETON, { $setOnInsert: SINGLETON }, { upsert: true, new: true, setDefaultsOnInsert: true }).orFail();
  },

  async pub(): Promise<EngagementSettingsPublic> {
    return toPublic(await this.get());
  },

  async update(input: EngagementSettingsInput, actorId: string): Promise<EngagementSettingsPublic> {
    const set: Record<string, unknown> = { updated_by: actorId };
    if (input.inactive_after_days !== undefined && input.inactive_after_days !== null) {
      const { min, max } = INACTIVE_DAYS_BOUNDS;
      const days = input.inactive_after_days;
      if (!Number.isInteger(days) || days < min || days > max) bad(`Enter a whole number of days from ${min} to ${max}`);
      set.inactive_after_days = days;
    }
    if (typeof input.highlight_inactive === 'boolean') set.highlight_inactive = input.highlight_inactive;
    const doc = await EngagementSettingsModel.findOneAndUpdate(
      SINGLETON,
      { $set: set, $setOnInsert: { singleton_key: SINGLETON.singleton_key } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).orFail();
    return toPublic(doc);
  },
};
