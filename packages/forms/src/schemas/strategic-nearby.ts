import { z } from 'zod';
import { isClockTime } from '@duncit/regex';
import { NEARBY_TYPES, type NearbyType } from '@duncit/utils';

import { NEARBY_RADIUS } from './nearby-leads';
import type { Translate } from './translate';

const radiusField = (t: Translate) => {
  const message = t('strategic.research.radiusRange', { vars: { min: NEARBY_RADIUS.min, max: NEARBY_RADIUS.max } });
  return z.number({ message }).min(NEARBY_RADIUS.min, message).max(NEARBY_RADIUS.max, message);
};

/**
 * Strategic Nearby Mapping: which address to look around, how far and for whom,
 * and the shortlist kept from what was found. Shared by the Onboarding and CRM
 * portals and the CRM app; the server refuses the same values.
 */
export const makeNearbyMapSchema = (t: Translate) =>
  z.object({
    centre_key: z.string().min(1, t('strategic.nearby.centre.required')),
    radius_km: radiusField(t),
    types: z.array(z.enum(NEARBY_TYPES)).min(1, t('strategic.research.lookRequired')),
  });

export type NearbyMapValues = z.infer<ReturnType<typeof makeNearbyMapSchema>>;

/** The form as the list stands: its address, radius and who it looks for. */
export const nearbyMapDefaults = (map: { centre?: { key: string } | null; radius_km: number; types: readonly NearbyType[] }): NearbyMapValues => ({
  centre_key: map.centre?.key ?? '',
  radius_km: map.radius_km,
  types: [...map.types],
});

export const NEARBY_EVERY_DAYS = { min: 1, max: 90 } as const;
/** What a zone may be asked to have of each before it counts as ready. The server's own limits. */
export const NEARBY_TARGET = { min: 1, max: 100_000 } as const;

/** Automatic update: how often every list is made again, at what time, and the radius a new one starts with. */
export const makeNearbySettingsSchema = (t: Translate) => {
  const daysMessage = t('strategic.nearby.settings.everyRange', { vars: NEARBY_EVERY_DAYS });
  const targetMessage = t('strategic.nearby.settings.targetRange', { vars: NEARBY_TARGET });
  const target = z.number({ message: targetMessage }).int(targetMessage).min(NEARBY_TARGET.min, targetMessage).max(NEARBY_TARGET.max, targetMessage);
  return z.object({
    auto_refresh: z.boolean(),
    every_days: z.number({ message: daysMessage }).int(daysMessage).min(NEARBY_EVERY_DAYS.min, daysMessage).max(NEARBY_EVERY_DAYS.max, daysMessage),
    run_time: z.string().refine(isClockTime, t('strategic.nearby.settings.timeRequired')),
    default_radius_km: radiusField(t),
    target_hosts: target,
    target_venues: target,
    target_users: target,
  });
};

export type NearbySettingsValues = z.infer<ReturnType<typeof makeNearbySettingsSchema>>;

export const STRATEGIC_SHORTLIST_LIMITS = { name: 120, note: 1000 } as const;

export const makeStrategicShortlistSchema = (t: Translate) => {
  const { name, note } = STRATEGIC_SHORTLIST_LIMITS;
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t('strategic.shortlist.nameRequired'))
      .max(name, t('strategic.shortlist.nameLong', { vars: { max: name } })),
    note: z
      .string()
      .trim()
      .max(note, t('strategic.shortlist.noteLong', { vars: { max: note } })),
  });
};

export type StrategicShortlistValues = z.infer<ReturnType<typeof makeStrategicShortlistSchema>>;

export const strategicShortlistDefaults: StrategicShortlistValues = { name: '', note: '' };
