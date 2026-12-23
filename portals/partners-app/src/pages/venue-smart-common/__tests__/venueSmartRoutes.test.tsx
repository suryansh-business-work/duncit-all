import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Routes, useParams } from 'react-router';
import { STUDIO_OPTION_LIST } from '@duncit/utils';
import { venueSmartRoutes } from '../venueSmartRoutes';

// Each page stands in as its name (plus the :id it reads), so the test checks
// which page a path opens, not the pages themselves (frames.test covers those).
const { stub } = vi.hoisted(() => ({
  stub: (name: string) => ({
    default: function Page() {
      const { id } = useParams();
      return <p>{id ? `${name} ${id}` : name}</p>;
    },
  }),
}));
vi.mock('../../venue-plans-page', () => stub('plans'));
vi.mock('../../venue-smart-pos-page/VenueSmartPosPage', () => stub('pos'));
vi.mock('../../venue-smart-kitchen-page/VenueSmartKitchenPage', () => stub('kitchen'));
vi.mock('../../venue-smart-pos-settings-page/VenueSmartPosSettingsPage', () => stub('pos-settings'));
vi.mock('../../venue-smart-tables-page/VenueSmartTablesPage', () => stub('tables'));
vi.mock('../../venue-smart-tables-page/VenueSmartTablePage', () => stub('table'));
vi.mock('../../venue-smart-devices-page/VenueSmartDevicesPage', () => stub('devices'));
vi.mock('../../venue-smart-cameras-page/VenueSmartCamerasPage', () => stub('cameras'));
vi.mock('../../venue-smart-cameras-page/VenueSmartCameraPage', () => stub('camera'));
vi.mock('../../venue-smart-insights-page/VenueSmartInsightsPage', () => stub('insights'));
vi.mock('../../venue-smart-reputation-page/VenueSmartReputationPage', () => stub('reputation'));
vi.mock('../../venue-smart-live-desk-page/VenueSmartLiveDeskPage', () => stub('live-desk'));

const authed = (page: ReactElement) => <section aria-label="signed in">{page}</section>;

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>{venueSmartRoutes(authed)}</Routes>
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
});

describe('venueSmartRoutes', () => {
  it.each([
    ['/venues/plans', 'plans'],
    ['/venues/smart/pos', 'pos'],
    ['/venues/smart/kitchen', 'kitchen'],
    ['/venues/smart/pos-settings', 'pos-settings'],
    ['/venues/smart/tables', 'tables'],
    ['/venues/smart/tables/t-7', 'table t-7'],
    ['/venues/smart/devices', 'devices'],
    ['/venues/smart/cameras', 'cameras'],
    ['/venues/smart/cameras/c-2', 'camera c-2'],
    ['/venues/smart/insights', 'insights'],
    ['/venues/smart/reputation', 'reputation'],
    ['/venues/smart/live-desk', 'live-desk'],
  ])('opens %s inside the signed-in wrapper', (path, page) => {
    open(path);
    expect(screen.getByRole('region', { name: 'signed in' }).textContent).toBe(page);
  });

  it('has a page for every Venue Smart option the Studio catalogue lists', () => {
    const smart = STUDIO_OPTION_LIST.VENUE.filter((option) => option.group === 'smart');
    expect(smart).toHaveLength(9);
    for (const option of smart) {
      cleanup();
      open(option.portal);
      expect(screen.getByRole('region', { name: 'signed in' }).textContent).not.toBe('');
    }
  });

  it('opens nothing for a path it does not own', () => {
    open('/venues/smart/unknown');
    expect(screen.queryByRole('region', { name: 'signed in' })).toBeNull();
  });
});
