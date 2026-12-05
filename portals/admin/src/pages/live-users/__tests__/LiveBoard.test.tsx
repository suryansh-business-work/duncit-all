import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../../__tests__/testkit';
import LiveBoard from '../LiveBoard';
import type { LiveReading } from '../useLiveDashboard';
import { dashboardFixture, storeFigure } from './fixtures';

/** The grid needs a layout engine jsdom lacks: the portal stub runs the columns over the rows the real client fetch returns. */
vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  DuncitTable: (await import('../../../__tests__/table-mock')).DuncitTable,
}));
vi.mock('../GrowthChart', () => ({ default: () => <div data-testid="growth-stub" /> }));
vi.mock('../PlatformDonut', () => ({ default: () => <div data-testid="donut-stub" /> }));
vi.mock('../LocationMap', () => ({ default: ({ rows }: { rows: unknown[] }) => <div data-testid="map-stub" data-rows={rows.length} /> }));

const filter = { range: 'LAST_7_DAYS' as const, country: null, state: null, location_id: null, platform: null };
const reading = (over: Partial<LiveReading> = {}): LiveReading => ({
  dashboard: dashboardFixture(),
  loading: false,
  error: null,
  status: 'LIVE',
  syncedAt: '2026-12-05T08:00:00.000Z',
  refresh: vi.fn(),
  ...over,
});

const kpi = (id: string) => within(screen.getByTestId(`live-kpi-${id}`));

describe('LiveBoard', () => {
  it('shows every headline figure, each platform once, and store downloads with their state', () => {
    renderWithProviders(<LiveBoard reading={reading()} filter={filter} onFilterChange={vi.fn()} />);
    expect(kpi('total').getByText('1,200')).toBeInTheDocument();
    expect(kpi('in-range').getByText('84')).toBeInTheDocument();
    expect(kpi('in-range').getByText('Last 7 days')).toBeInTheDocument();
    expect(kpi('today').getByText('9')).toBeInTheDocument();
    expect(kpi('active').getByText('19')).toBeInTheDocument();
    expect(kpi('active').getByText('Sessions in the last 5 min')).toBeInTheDocument();
    expect(kpi('growth').getByText('+20%')).toBeInTheDocument();
    expect(kpi('registrations-android').getByText('700')).toBeInTheDocument();
    expect(kpi('registrations-android').getByText('50 new in this period, 12 active now')).toBeInTheDocument();
    expect(kpi('registrations-ios').getByText('300')).toBeInTheDocument();
    expect(kpi('registrations-mweb').getByText('150')).toBeInTheDocument();
    // Android has five of seven store days published: the figure says so rather than passing for a week.
    expect(kpi('downloads-android').getByText(/410/)).toBeInTheDocument();
    expect(kpi('downloads-android').getByText(/Latest published day: 61/)).toBeInTheDocument();
    // A store that is not set up says so; it never shows as 0 downloads.
    expect(kpi('downloads-ios').getByText('Not connected')).toBeInTheDocument();
    expect(kpi('downloads-ios').getByText('Latest published day: Not connected')).toBeInTheDocument();
    expect(screen.getByTestId('live-unknown-note')).toHaveTextContent('40 older accounts');
    expect(screen.getByTestId('live-status-chip')).toHaveAttribute('data-status', 'LIVE');
  });

  it('lists store downloads by country, largest first, and the city table with an unnamed city', async () => {
    renderWithProviders(<LiveBoard reading={reading()} filter={filter} onFilterChange={vi.fn()} />);
    const downloads = within(screen.getByTestId('live-downloads'));
    const countries = downloads.getAllByRole('listitem').map((item) => item.textContent);
    expect(countries[0]).toMatch(/India.*400/);
    expect(countries[1]).toMatch(/United Arab Emirates.*30/);
    const table = within(screen.getByTestId('live-panel-cities'));
    expect(await table.findAllByTestId('table-row')).toHaveLength(2);
    // Largest city first; the members with no city chosen fell 20%.
    expect(table.getAllByTestId('cell-growth_pct').map((cell) => cell.textContent)).toEqual(['+20%', '-20%']);
    expect(screen.getByTestId('map-stub')).toHaveAttribute('data-rows', '2');
  });

  it('says so when the stores published no country split for the days', () => {
    const { downloads } = dashboardFixture();
    const noCountries = downloads && { ...downloads, range: { ...downloads.range, countries: [] } };
    renderWithProviders(<LiveBoard reading={reading({ dashboard: dashboardFixture({ downloads: noCountries }) })} filter={filter} onFilterChange={vi.fn()} />);
    expect(screen.getByTestId('live-downloads-no-countries')).toHaveTextContent('No country figures are published for these days.');
    expect(within(screen.getByTestId('live-downloads')).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('shows a dash, never a 0, for a store day reported without a downloads figure', () => {
    const { downloads } = dashboardFixture();
    const blank = downloads && {
      ...downloads,
      range: { ...downloads.range, platforms: [{ ...downloads.range.platforms[0], store: storeFigure('ANDROID', null, 'REPORTED') }] },
    };
    renderWithProviders(<LiveBoard reading={reading({ dashboard: dashboardFixture({ downloads: blank }) })} filter={filter} onFilterChange={vi.fn()} />);
    const android = within(screen.getByTestId('live-downloads-android'));
    expect(android.getByText('—')).toBeInTheDocument();
    expect(android.getByText('Reported')).toBeInTheDocument();
  });

  it('says why downloads are missing: a scoped reader, or the member web', () => {
    const { unmount } = renderWithProviders(<LiveBoard reading={reading({ dashboard: dashboardFixture({ downloads: null, scoped: true }) })} filter={filter} onFilterChange={vi.fn()} />);
    expect(screen.getByTestId('live-downloads-none')).toHaveTextContent(/Super Admins and Analytics Managers/);
    expect(screen.queryByTestId('live-kpi-downloads-android')).toBeNull();
    unmount();
    renderWithProviders(<LiveBoard reading={reading({ dashboard: dashboardFixture({ downloads: null }) })} filter={{ ...filter, platform: 'MWEB' }} onFilterChange={vi.fn()} />);
    expect(screen.getByTestId('live-downloads-none')).toHaveTextContent(/member web has no store downloads/);
  });

  it('marks a narrowed reading’s active figure as members only, and growth with nothing to compare', () => {
    const dashboard = dashboardFixture({
      active_now: { __typename: 'LiveUsersActiveNow', people: 3, devices: 3, window_minutes: 5, visitors_included: false },
      registrations: { __typename: 'LiveUsersRegistrations', total: 5, in_range: 5, today: 1, previous: null, growth_pct: null, unknown_platform: 0 },
    });
    renderWithProviders(<LiveBoard reading={reading({ dashboard })} filter={filter} onFilterChange={vi.fn()} />);
    expect(kpi('active').getByText('Signed-in members in the last 5 min')).toBeInTheDocument();
    expect(kpi('growth').getByText('Nothing to compare')).toBeInTheDocument();
    expect(screen.queryByTestId('live-unknown-note')).toBeNull();
  });

  it('shows a skeleton while the first reading loads, and an error with retry when it fails', () => {
    const refresh = vi.fn();
    const { unmount } = renderWithProviders(<LiveBoard reading={reading({ dashboard: null, loading: true, syncedAt: null })} filter={filter} onFilterChange={vi.fn()} />);
    expect(screen.getByTestId('live-loading')).toBeInTheDocument();
    expect(screen.getByTestId('live-synced-at')).toHaveTextContent('Not synced yet');
    unmount();
    renderWithProviders(<LiveBoard reading={reading({ dashboard: null, error: new Error('down'), status: 'OFFLINE', refresh })} filter={filter} onFilterChange={vi.fn()} />);
    fireEvent.click(within(screen.getByTestId('live-error')).getByRole('button'));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('live-status-chip')).toHaveTextContent('Offline');
  });

  it('lays out one screen for a TV: tiles and charts, no table or downloads panel', () => {
    renderWithProviders(<LiveBoard tv reading={reading({ status: 'POLLING' })} filter={filter} onFilterChange={vi.fn()} actions={<span data-testid="tv-actions" />} />);
    expect(screen.getByTestId('live-board')).toHaveAttribute('data-mode', 'tv');
    expect(screen.getByTestId('growth-stub')).toBeInTheDocument();
    expect(screen.getByTestId('tv-actions')).toBeInTheDocument();
    expect(screen.queryByTestId('live-panel-cities')).toBeNull();
    expect(screen.queryByTestId('live-panel-downloads')).toBeNull();
    expect(screen.getByTestId('live-status-chip')).toHaveTextContent('Auto-refresh');
  });

  it('passes each filter change up, with "All" as no value, and refreshes on demand', () => {
    const onFilterChange = vi.fn();
    const refresh = vi.fn();
    renderWithProviders(<LiveBoard reading={reading({ refresh })} filter={{ ...filter, platform: 'ANDROID' }} onFilterChange={onFilterChange} />);
    fireEvent.change(screen.getByTestId('live-filter-country'), { target: { value: 'India' } });
    expect(onFilterChange).toHaveBeenLastCalledWith('country', 'India');
    fireEvent.change(screen.getByTestId('live-filter-platform'), { target: { value: '' } });
    expect(onFilterChange).toHaveBeenLastCalledWith('platform', null);
    fireEvent.change(screen.getByTestId('live-filter-city'), { target: { value: '64b000000000000000000002' } });
    expect(onFilterChange).toHaveBeenLastCalledWith('location_id', '64b000000000000000000002');
    fireEvent.change(screen.getByTestId('live-filter-state'), { target: { value: 'Maharashtra' } });
    expect(onFilterChange).toHaveBeenLastCalledWith('state', 'Maharashtra');
    fireEvent.change(screen.getByTestId('live-filter-range'), { target: { value: 'ALL_TIME' } });
    expect(onFilterChange).toHaveBeenLastCalledWith('range', 'ALL_TIME');
    fireEvent.click(screen.getByTestId('live-refresh'));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
