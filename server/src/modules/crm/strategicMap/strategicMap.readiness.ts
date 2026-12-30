import { MAP_LIMITS } from './strategicMap.constants';
import type { MapSettingsDoc } from './strategicMap.model';

/**
 * How ready a zone is, on twelve steps. The weakest of hosts, venues and users
 * decides: plenty of two does not make up for having none of the third.
 *
 * Pure.
 */

export const READINESS_LEVELS = 12;

export interface ZoneCounts {
  hosts: number;
  venues: number;
  users: number;
}

export type ZoneTargets = Pick<MapSettingsDoc, 'target_hosts' | 'target_venues' | 'target_users'>;

/** The targets in force; settings saved before the benchmark have none. */
export const targetsOf = (settings: Partial<ZoneTargets>): ZoneTargets => ({
  target_hosts: settings.target_hosts ?? MAP_LIMITS.targets.hosts,
  target_venues: settings.target_venues ?? MAP_LIMITS.targets.venues,
  target_users: settings.target_users ?? MAP_LIMITS.targets.users,
});

/** 1 (one of the three is missing) to 12 (all three meet their target). */
export function levelOf({ hosts, venues, users }: ZoneCounts, settings: Partial<ZoneTargets>): number {
  const { target_hosts, target_venues, target_users } = targetsOf(settings);
  const weakest = Math.min(hosts / target_hosts, venues / target_venues, users / target_users, 1);
  return 1 + Math.floor(weakest * (READINESS_LEVELS - 1));
}
