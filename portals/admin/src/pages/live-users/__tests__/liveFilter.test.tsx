import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { changeFilter, filterFromParams, filterToParams, placeChoices, useLiveFilter, withSearch, type LiveFilterState } from '../liveFilter';
import { dashboardFixture } from './fixtures';

/** The board's filters live in the address: read, written, cascaded and narrowed. */

const ALL: LiveFilterState = { range: 'TODAY', country: null, state: null, location_id: null, platform: null };
const params = (text: string) => new URLSearchParams(text);

describe('filterFromParams', () => {
  it('reads every filter, with the city under "city"', () => {
    expect(filterFromParams(params('range=LAST_7_DAYS&country=India&state=UP&city=loc-1&platform=IOS'))).toEqual({
      range: 'LAST_7_DAYS',
      country: 'India',
      state: 'UP',
      location_id: 'loc-1',
      platform: 'IOS',
    });
  });

  it('falls back to today and All for missing, blank or unknown values', () => {
    expect(filterFromParams(params(''))).toEqual(ALL);
    expect(filterFromParams(params('range=FOREVER&platform=WINDOWS&country=%20%20'))).toEqual(ALL);
  });

  it('starts from a share link’s filter, which the address overrides — even with an explicit blank', () => {
    const start = { range: 'LAST_30_DAYS' as const, platform: 'ANDROID' as const, country: 'India' };
    expect(filterFromParams(params(''), start)).toMatchObject({ range: 'LAST_30_DAYS', platform: 'ANDROID', country: 'India' });
    expect(filterFromParams(params('platform=&range=TODAY'), start)).toMatchObject({ range: 'TODAY', platform: null, country: 'India' });
  });
});

describe('filterToParams and withSearch', () => {
  it('writes only what differs from today and All', () => {
    expect(filterToParams(ALL).toString()).toBe('');
    expect(filterToParams({ ...ALL, range: 'ALL_TIME', location_id: 'loc-1', platform: 'MWEB' }).toString()).toBe('range=ALL_TIME&city=loc-1&platform=MWEB');
  });

  it('adds the query string only when there is one', () => {
    expect(withSearch('/tv/users', '')).toBe('/tv/users');
    expect(withSearch('/tv/users', 'range=ALL_TIME')).toBe('/tv/users?range=ALL_TIME');
  });
});

describe('changeFilter', () => {
  const placed = { ...ALL, country: 'India', state: 'UP', location_id: 'loc-1' };

  it('clears the state and city when the country changes, and the city when the state does', () => {
    expect(changeFilter(placed, 'country', 'UAE')).toMatchObject({ country: 'UAE', state: null, location_id: null });
    expect(changeFilter(placed, 'state', 'MH')).toMatchObject({ country: 'India', state: 'MH', location_id: null });
    expect(changeFilter(placed, 'location_id', 'loc-2')).toMatchObject({ country: 'India', state: 'UP', location_id: 'loc-2' });
  });

  it('keeps range and platform to their allowed values', () => {
    expect(changeFilter(placed, 'range', 'LAST_24_HOURS').range).toBe('LAST_24_HOURS');
    expect(changeFilter(placed, 'range', 'NONSENSE').range).toBe('TODAY');
    expect(changeFilter(placed, 'platform', 'ANDROID').platform).toBe('ANDROID');
    expect(changeFilter(placed, 'platform', null).platform).toBeNull();
  });
});

describe('placeChoices', () => {
  const { options } = dashboardFixture();

  it('lists every country, then only the chosen country’s states and the chosen state’s cities', () => {
    expect(placeChoices(options, ALL)).toMatchObject({ countries: ['India', 'UAE'], states: ['Dubai', 'Maharashtra', 'Uttar Pradesh'] });
    const india = placeChoices(options, { ...ALL, country: 'India' });
    expect(india.states).toEqual(['Maharashtra', 'Uttar Pradesh']);
    expect(india.cities.map((city) => city.city)).toEqual(['Lucknow', 'Pune']);
    expect(placeChoices(options, { ...ALL, country: 'India', state: 'Maharashtra' }).cities.map((city) => city.city)).toEqual(['Pune']);
  });
});

describe('useLiveFilter', () => {
  const wrap = (entry: string) =>
    function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
      return <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>;
    };

  it('reads the address and writes changes back to it', () => {
    const { result } = renderHook(() => ({ live: useLiveFilter(), location: useLocation() }), { wrapper: wrap('/users/realtime?country=India&city=loc-1') });
    expect(result.current.live.filter).toMatchObject({ country: 'India', location_id: 'loc-1' });
    act(() => result.current.live.setFilter('country', 'UAE'));
    expect(result.current.location.search).toBe('?country=UAE');
    expect(result.current.live.search).toBe('country=UAE');
  });

  it('writes "All" out explicitly over a share link’s own filter', () => {
    const start = { platform: 'ANDROID' as const };
    const { result } = renderHook(() => ({ live: useLiveFilter(start), location: useLocation() }), { wrapper: wrap('/live/t') });
    expect(result.current.live.filter.platform).toBe('ANDROID');
    act(() => result.current.live.setFilter('platform', null));
    expect(result.current.live.filter.platform).toBeNull();
    expect(new URLSearchParams(result.current.location.search).get('platform')).toBe('');
  });
});
