import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTheme } from '@mui/material/styles';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TableQuerySnapshot } from '@duncit/table';
import { nearbyShade } from '@duncit/utils';
import { NearbyMapping, ReadinessChip, ReadinessScale } from '../src';
import { NEARBY_AREA_USERS, NEARBY_CENTRES, NEARBY_MAP, NEARBY_MAP_PINS } from '../src/nearby/nearbyQueries';
import type { NearbyMap } from '../src/types';
import { answer, asked, resetApollo } from './hooks-mock';
import { areaUser, centres, match, nearbyMap, neverMade, record, zone } from './nearby-fixtures';
import { fetchArgs, rows, rowsOf, seen } from './table-mock';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);
vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));

// The map has its own tests; here it is the colour and the types it is given.
const drawn = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }));
vi.mock('../src/map/NetworkMap', () => ({
  default: (props: Record<string, unknown>) => {
    drawn.props = props;
    return <div data-testid="map" />;
  },
}));

const palette = createTheme().palette;
const COLORS = { LOW: palette.error.main, MEDIUM: palette.warning.main, HIGH: palette.success.main };
const level = (at: number, band: 'LOW' | 'MEDIUM' | 'HIGH') => `${en('strategic.nearby.readiness.level', { vars: { level: at, levels: 12 } })}, ${en(`strategic.nearby.readiness.bands.${band}`)}`;

beforeEach(() => {
  resetApollo();
  drawn.props = null;
  fetchArgs.mockReset();
  rows.current = [match()] as never;
  answer(NEARBY_CENTRES, { data: { strategicNearbyCentres: centres() } });
  answer(NEARBY_MAP_PINS, { data: { strategicNearbyMapPins: { pins: [], total: 0 } } });
});

const open = (map: NearbyMap) => {
  answer(NEARBY_MAP, { data: { strategicNearbyMap: map } });
  return renderWithProviders(<NearbyMapping tableId="test.nearby" anchorId="anchor-1" />);
};
/** The table saying what it now searches and filters by, its pinned filters included, as the shared one does. */
const report = () =>
  act(() => seen.current?.onQueryChange?.({ query: { page: 1, pageSize: 25, search: '', sortBy: null, sortDir: 'asc', filters: seen.current.externalFilters ?? [] }, total: 1 } as unknown as TableQuerySnapshot));
const card = () => screen.getByTestId('nearby-readiness');
const pillar = (name: string) => screen.getByTestId(`nearby-pillar-${name}`);

describe('how ready the zone is', () => {
  it('says its level, what holds it back and each of the three against its target', () => {
    open(nearbyMap({ area: zone() }));
    expect(within(card()).getByRole('status')).toHaveTextContent(level(7, 'MEDIUM'));
    expect(within(card()).getByRole('status')).toHaveTextContent(
      en('strategic.nearby.readiness.shortOf', { vars: { list: `${en('strategic.nearby.readiness.hosts')}, ${en('strategic.nearby.readiness.users')}` } })
    );
    expect(pillar('hosts')).toHaveTextContent(en('strategic.nearby.readiness.ofTarget', { vars: { count: 2, target: 3 } }));
    expect(pillar('hosts')).toHaveTextContent(en('strategic.nearby.readiness.toOnboard', { count: 5 }));
    expect(pillar('venues')).toHaveTextContent(en('strategic.nearby.readiness.toOnboard', { count: 1 }));
    expect(pillar('users')).toHaveTextContent(`${en('strategic.nearby.readiness.booked', { count: 40 })}, ${en('strategic.nearby.readiness.selected', { count: 30 })}`);
    // A bar never runs past full, however far over its target a count is.
    expect(within(pillar('venues')).getByRole('progressbar', { name: en('strategic.nearby.readiness.venues') })).toHaveAttribute('aria-valuenow', '100');
    expect(within(pillar('users')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');
    expect(screen.getByTestId('nearby-city-only')).toHaveTextContent(en('strategic.nearby.readiness.cityOnly', { count: 12, vars: { city: 'Mumbai' } }));
  });

  it('rings the zone’s own shade on the scale of twelve and says what each colour means', () => {
    open(nearbyMap({ area: zone({ level: 12, hosts: 3, users: 120, city_only_users: 0 }) }));
    const steps = within(screen.getByTestId('nearby-scale')).getAllByRole('listitem');
    expect(steps).toHaveLength(12);
    expect(steps.filter((step) => step.getAttribute('aria-current') === 'true')).toEqual([steps[11]]);
    expect(steps[0]).toHaveAccessibleName(en('strategic.nearby.readiness.shade', { vars: { level: 1, band: en('strategic.nearby.readiness.bands.LOW') } }));
    for (const band of ['LOW', 'MEDIUM', 'HIGH']) expect(screen.getByTestId('nearby-scale')).toHaveTextContent(en(`strategic.nearby.readiness.bandHints.${band}`));
    expect(within(card()).getByRole('status')).toHaveTextContent(en('strategic.nearby.readiness.allMet'));
    expect(screen.queryByTestId('nearby-city-only')).toBeNull();
  });

  it('fills the circle on the map with the level’s shade', () => {
    open(nearbyMap({ area: zone({ level: 3 }) }));
    report();
    expect(drawn.props).toMatchObject({ areaColor: nearbyShade(3, COLORS) });
  });

  it('says a list counted before the benchmark needs making again, and leaves the circle plain', () => {
    open(nearbyMap({ area: null }));
    report();
    expect(card()).toHaveTextContent(en('strategic.nearby.readiness.notCounted'));
    expect(screen.queryByTestId('nearby-scale')).toBeNull();
    expect(drawn.props?.areaColor).toBeUndefined();
  });

  it('says nothing about a list never made', () => {
    open(neverMade());
    expect(screen.queryByTestId('nearby-readiness')).toBeNull();
    expect(screen.queryByTestId('nearby-views')).toBeNull();
  });

  it('gives the counts but no names to somebody who may only read', () => {
    open(nearbyMap({ area: zone(), can_manage: false }));
    expect(pillar('users')).toHaveTextContent(en('strategic.nearby.readiness.ofTarget', { vars: { count: 60, target: 100 } }));
    expect(screen.queryByTestId('nearby-view-users')).toBeNull();
  });
});

describe('the members behind the count', () => {
  it('opens on the users of this zone, with why each one is counted, and closes again', async () => {
    open(nearbyMap({ area: zone() }));
    rowsOf['strategic.area-users'] = [areaUser(), areaUser({ id: 'user-2', name: 'Chirag Test', booked: false, bookings: 0, last_booked_at: null }), areaUser({ id: 'user-3', name: 'Kiran Test', selected: false })] as never;
    await userEvent.click(screen.getByTestId('nearby-view-users'));
    const drawer = screen.getByRole('presentation');
    expect(drawer).toHaveTextContent(en('strategic.nearby.areaUsers.hint'));
    expect(fetchArgs).toHaveBeenCalledWith(expect.anything(), NEARBY_AREA_USERS, 'strategicNearbyAreaUsersTable', { extraVariables: { anchor_id: 'anchor-1' } }, ['anchor-1']);
    const why = (id: string) => within(within(drawer).getByTestId(`row-${id}`)).getByTestId('cell-booked').dataset.value;
    const BOOKED = en('strategic.nearby.areaUsers.booked');
    const SELECTED = en('strategic.nearby.areaUsers.selected');
    expect([why('user-1'), why('user-2'), why('user-3')]).toEqual([`${BOOKED}, ${SELECTED}`, SELECTED, BOOKED]);
    expect(within(within(drawer).getByTestId('row-user-1')).getByTestId('cell-booked')).toHaveTextContent(SELECTED);
    await userEvent.click(within(drawer).getByRole('button', { name: en('strategic.close') }));
    expect(screen.queryByText(en('strategic.nearby.areaUsers.hint'))).toBeNull();
  });
});

describe('which kind a list shows', () => {
  const chip = (view: string) => screen.getByTestId(`nearby-view-${view}`);
  const only = (type: string) => [{ field: 'entity_type', op: 'eq', value: type }];
  const around = (entity_type: 'HOST' | 'VENUE' | 'COMMUNITY') => nearbyMap({ anchor: record({ entity_type }), total: 9, hosts: 4, venues: 5, creators: 0 });

  it.each([
    ['VENUE', 'HOST'],
    ['HOST', 'VENUE'],
  ] as const)('opens a %s on its %s list, on the table and the map alike', (anchor, view) => {
    open(around(anchor));
    expect(chip(view)).toHaveAttribute('aria-pressed', 'true');
    expect(seen.current?.externalFilters).toEqual(only(view));
    report();
    expect(asked.get(NEARBY_MAP_PINS)?.variables).toMatchObject({ query: { filters: [{ field: 'entity_type', value: view }] } });
  });

  it('opens anybody else on everybody, and narrows when a kind is picked', async () => {
    open(around('COMMUNITY'));
    expect(chip('ALL')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('ALL')).toHaveTextContent(`${en('strategic.nearby.views.all')} (9)`);
    expect(chip('HOST')).toHaveTextContent('(4)');
    expect(seen.current?.externalFilters).toEqual([]);
    // A picked row is let go when another kind is shown: it may not be on the new list.
    await userEvent.click(screen.getByRole('button', { name: 'open row' }));
    expect(screen.getByTestId('row-venue-1')).toHaveAttribute('style');
    await userEvent.click(chip('VENUE'));
    expect(chip('VENUE')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('row-venue-1').getAttribute('style') ?? '').toBe('');
    expect(seen.current?.externalFilters).toEqual(only('VENUE'));
    report();
    expect(asked.get(NEARBY_MAP_PINS)?.variables).toMatchObject({ query: { filters: [{ field: 'entity_type', op: 'eq', value: 'VENUE' }] } });
  });
});

describe('the pieces on a list of zones', () => {
  it('shows one zone as its number and band, not by colour alone', () => {
    renderWithProviders(<ReadinessChip level={2} />);
    expect(screen.getByText(level(2, 'LOW'))).toBeInTheDocument();
  });

  it('shows the benchmark with no zone of its own', () => {
    renderWithProviders(<ReadinessScale />);
    expect(screen.getAllByRole('listitem').filter((step) => step.hasAttribute('aria-current'))).toHaveLength(0);
  });
});
