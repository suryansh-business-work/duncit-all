import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { LiveUsersFilter, LiveUsersLocationOption, LiveUsersPlatform, LiveUsersRange } from './documents';

/**
 * The board's filters, kept in the address so a copied link, the TV screen and
 * a reload open on the same view. Country, State and City narrow each other:
 * picking a country clears the state and city, picking a state clears the city.
 */

export const LIVE_RANGES: readonly LiveUsersRange[] = ['TODAY', 'LAST_24_HOURS', 'LAST_7_DAYS', 'LAST_30_DAYS', 'ALL_TIME'];
export const LIVE_PLATFORMS: readonly LiveUsersPlatform[] = ['ANDROID', 'IOS', 'MWEB'];
export const DEFAULT_RANGE: LiveUsersRange = 'TODAY';

export interface LiveFilterState {
  range: LiveUsersRange;
  country: string | null;
  state: string | null;
  location_id: string | null;
  platform: LiveUsersPlatform | null;
}

export type LiveFilterKey = keyof LiveFilterState;

/** The address names a city by its Location id under "city". */
const PARAM: Record<LiveFilterKey, string> = {
  range: 'range',
  country: 'country',
  state: 'state',
  location_id: 'city',
  platform: 'platform',
};

const oneOf = <T extends string>(value: string | null | undefined, allowed: readonly T[]): T | null =>
  allowed.find((item) => item === value) ?? null;

const text = (value: string | null | undefined) => (value?.trim() ? value.trim() : null);

/** The filters in an address, each one falling back to the given starting point (a share link's own). */
export function filterFromParams(params: URLSearchParams, start: Partial<LiveFilterState> = {}): LiveFilterState {
  const read = (key: LiveFilterKey) => (params.has(PARAM[key]) ? params.get(PARAM[key]) : (start[key] ?? null));
  return {
    range: oneOf(read('range'), LIVE_RANGES) ?? DEFAULT_RANGE,
    country: text(read('country')),
    state: text(read('state')),
    location_id: text(read('location_id')),
    platform: oneOf(read('platform'), LIVE_PLATFORMS),
  };
}

/** The address for a set of filters: only what differs from "All" and today. */
export function filterToParams(filter: LiveFilterState): URLSearchParams {
  const params = new URLSearchParams();
  (Object.keys(PARAM) as LiveFilterKey[]).forEach((key) => {
    const value = filter[key];
    if (value && !(key === 'range' && value === DEFAULT_RANGE)) params.set(PARAM[key], value);
  });
  return params;
}

/** One filter changed, with the places below it cleared. */
export function changeFilter(filter: LiveFilterState, key: LiveFilterKey, value: string | null): LiveFilterState {
  if (key === 'range') return { ...filter, range: oneOf(value, LIVE_RANGES) ?? DEFAULT_RANGE };
  if (key === 'platform') return { ...filter, platform: oneOf(value, LIVE_PLATFORMS) };
  if (key === 'country') return { ...filter, country: value, state: null, location_id: null };
  if (key === 'state') return { ...filter, state: value, location_id: null };
  return { ...filter, location_id: value };
}

/** What the server is asked for. */
export const filterInput = (filter: LiveFilterState): LiveUsersFilter => ({ ...filter });

const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));

/** The countries, the states of the chosen country, and the cities of the chosen state. */
export function placeChoices(options: readonly LiveUsersLocationOption[], filter: LiveFilterState) {
  const inCountry = options.filter((option) => !filter.country || option.country === filter.country);
  const inState = inCountry.filter((option) => !filter.state || option.state === filter.state);
  return {
    countries: unique(options.map((option) => option.country)),
    states: unique(inCountry.map((option) => option.state)),
    cities: [...inState].sort((a, b) => a.city.localeCompare(b.city)),
  };
}

/** The filters in this page's address, and a setter that keeps the address in step. */
export function useLiveFilter(start?: Partial<LiveFilterState>) {
  const [params, setParams] = useSearchParams();
  const filter = useMemo(() => filterFromParams(params, start), [params, start]);
  const setFilter = useCallback(
    (key: LiveFilterKey, value: string | null) => {
      const next = filterToParams(changeFilter(filter, key, value));
      // A share link's own filter is the starting point: "All" must be written out to override it.
      if (start) {
        (Object.keys(PARAM) as LiveFilterKey[]).forEach((k) => {
          if (!next.has(PARAM[k])) next.set(PARAM[k], '');
        });
      }
      setParams(next, { replace: true });
    },
    [filter, setParams, start]
  );
  return { filter, setFilter, search: filterToParams(filter).toString() };
}

/** A path with the filters' query string, when there is one. */
export const withSearch = (path: string, search: string) => (search ? `${path}?${search}` : path);
