import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { formatDate, formatTime } from '@duncit/app-settings';
import GrowthChart, { bucketLabel } from '../GrowthChart';
import LocationMap from '../LocationMap';
import PlatformDonut from '../PlatformDonut';
import { MAX_RADIUS_M } from '../cityCircles';
import { dashboardFixture } from './fixtures';

/** chart.js needs a canvas jsdom lacks: a probe keeps what the chart was handed, so data and tooltip text are asserted for real. */
interface Probe {
  data: { labels: string[]; datasets: { data: number[] }[] };
  options: { plugins: { tooltip: { callbacks: { label: (item: unknown) => string } } }; scales: Record<string, { position?: string }> };
}
const charts = vi.hoisted(() => ({ props: {} as Record<string, Probe> }));
vi.mock('react-chartjs-2', () => ({
  Line: (props: { data: unknown; options: unknown }) => {
    charts.props.line = props as never;
    return <div data-testid="line-probe" />;
  },
  Doughnut: (props: { data: unknown; options: unknown }) => {
    charts.props.doughnut = props as never;
    return <div data-testid="doughnut-probe" />;
  },
}));

const maps = vi.hoisted(() => ({ key: 'maps-key', load: vi.fn() }));
vi.mock('../../../../../../packages/location/src/queries', async (load) => ({ ...(await load<object>()), useGoogleMapsApiKey: () => maps.key }));
vi.mock('../../../../../../packages/location/src/googleMapsJs', () => ({ loadGoogleMaps: maps.load }));

beforeEach(() => {
  charts.props = {};
  maps.key = 'maps-key';
  maps.load.mockReset();
});

describe('GrowthChart', () => {
  it('draws new registrations and the running total, with tooltips that name each', () => {
    render(<GrowthChart dashboard={dashboardFixture()} />);
    const { data, options } = charts.props.line;
    expect(data.labels).toEqual(['2026-12-03T18:30:00.000Z', '2026-12-04T18:30:00.000Z'].map(formatDate));
    expect(data.datasets.map((set) => set.data)).toEqual([[10, 20], [1180, 1200]]);
    expect(options.plugins.tooltip.callbacks.label({ dataset: { label: 'New registrations' }, parsed: { y: 1200 } })).toBe('New registrations: 1,200');
    expect(options.scales.total.position).toBe('right');
  });

  it('labels hours by the time of day, and says so when the period had no sign-ups', () => {
    expect(bucketLabel('2026-12-05T04:30:00.000Z', 'HOUR')).toBe(formatTime('2026-12-05T04:30:00.000Z'));
    const quiet = dashboardFixture().growth.map((point) => ({ ...point, new_users: 0 }));
    render(<GrowthChart dashboard={dashboardFixture({ growth: quiet })} />);
    expect(screen.getByTestId('live-growth-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('line-probe')).toBeNull();
  });
});

describe('PlatformDonut', () => {
  it('splits members by sign-up platform, leaving out empty ones, with the numbers in the legend', () => {
    const platforms = dashboardFixture().platforms.map((row) => (row.platform === 'OTHER' ? { ...row, total: 0 } : row));
    render(<PlatformDonut platforms={platforms} />);
    const { data, options } = charts.props.doughnut;
    expect(data.labels).toEqual(['Android', 'iOS', 'mWeb', 'Not recorded']);
    expect(data.datasets[0].data).toEqual([700, 300, 150, 40]);
    expect(options.plugins.tooltip.callbacks.label({ label: 'Android', parsed: 700 })).toBe('Android: 700');
    expect(within(screen.getByTestId('live-donut-android')).getByText('59%')).toBeInTheDocument();
    expect(screen.queryByTestId('live-donut-other')).toBeNull();
  });

  it('says there is nothing to split yet', () => {
    render(<PlatformDonut platforms={dashboardFixture().platforms.map((row) => ({ ...row, total: 0 }))} />);
    expect(screen.getByTestId('live-donut-empty')).toBeInTheDocument();
  });
});

describe('LocationMap', () => {
  const fakeMaps = () => {
    const map = { setOptions: vi.fn(), setCenter: vi.fn(), fitBounds: vi.fn() };
    const circles: { options: Record<string, unknown>; setMap: ReturnType<typeof vi.fn> }[] = [];
    const api = {
      Map: vi.fn(() => map),
      Circle: vi.fn((options: Record<string, unknown>) => {
        const circle = { options, setMap: vi.fn(), getBounds: vi.fn() };
        circles.push(circle);
        return circle;
      }),
    };
    return { api, map, circles };
  };

  it('draws one circle per placed city and fits them once, not on every re-read', async () => {
    const { api, map, circles } = fakeMaps();
    maps.load.mockResolvedValue(api);
    const { rows } = { rows: dashboardFixture().locations };
    const { rerender } = render(<LocationMap rows={rows} />);
    await waitFor(() => expect(circles).toHaveLength(1));
    expect(api.Map).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ center: { lat: 26.85, lng: 80.95 } }));
    expect(circles[0].options).toMatchObject({ center: { lat: 26.85, lng: 80.95 }, radius: MAX_RADIUS_M, map });
    expect(map.fitBounds).toHaveBeenCalledTimes(1);

    rerender(<LocationMap rows={rows.map((row) => ({ ...row, total: row.total + 1 }))} />);
    await waitFor(() => expect(circles).toHaveLength(2));
    expect(circles[0].setMap).toHaveBeenCalledWith(null);
    expect(map.fitBounds).toHaveBeenCalledTimes(1);
  });

  it('says when no key is set, the script failed, or no city has members', async () => {
    maps.key = '';
    const { unmount } = render(<LocationMap rows={dashboardFixture().locations} />);
    expect(screen.getByTestId('live-map-no-key')).toBeInTheDocument();
    unmount();

    maps.key = 'maps-key';
    maps.load.mockRejectedValueOnce(new Error('MAPS_SCRIPT_FAILED'));
    const failed = render(<LocationMap rows={dashboardFixture().locations} />);
    expect(await screen.findByTestId('live-map-failed')).toBeInTheDocument();
    failed.unmount();

    maps.load.mockResolvedValueOnce(fakeMaps().api);
    render(<LocationMap rows={[]} />);
    expect(await screen.findByTestId('live-map-empty')).toBeInTheDocument();
  });
});
