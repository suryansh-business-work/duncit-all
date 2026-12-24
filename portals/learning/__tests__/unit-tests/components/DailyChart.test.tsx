import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import DailyChart from '../../../src/components/DailyChart';
import { dailyPoint } from '../helpers/fixtures';
import { renderScreen } from '../helpers/render';
import type { LearningDailyPoint } from '../../../src/lib/types';

interface BarProps {
  data: { labels: string[]; datasets: { label: string; data: number[]; stack?: string; maxBarThickness: number }[] };
  options: {
    plugins: { legend: { display: boolean }; tooltip: { callbacks: { label: (item: { dataset: { label?: string }; parsed: { y: number | null } }) => string } } };
    scales: { x: { stacked: boolean }; y: { stacked: boolean } };
  };
  'aria-label': string;
}
const bar = vi.hoisted(() => ({ props: null as BarProps | null }));
vi.mock('react-chartjs-2', () => ({
  Bar: (props: BarProps) => {
    bar.props = props;
    return <canvas role="img" aria-label={props['aria-label']} />;
  },
}));

const DAYS = [dailyPoint('2026-12-22', 30, { fast_minutes: 10 }), dailyPoint('2026-12-23', 0), dailyPoint('2026-12-24', 45)] as unknown as LearningDailyPoint[];
const mount = (days: LearningDailyPoint[], showFast = false) => renderScreen(<DailyChart days={days} title="Minutes per day" showFast={showFast} />, {});

beforeEach(() => {
  bar.props = null;
});

describe('DailyChart', () => {
  it('says so, and draws no chart, when nothing was watched', () => {
    mount([dailyPoint('2026-12-22', 0)] as unknown as LearningDailyPoint[]);

    expect(screen.getByText('No videos were watched in this period.')).toBeTruthy();
    expect(bar.props).toBeNull();
  });

  it('draws one bar series of minutes per day, named for screen readers with the total', () => {
    mount(DAYS);

    expect(screen.getByRole('img', { name: 'Minutes per day: 75 min watched over 2 days with activity.' })).toBeTruthy();
    expect(bar.props?.data.labels).toHaveLength(3);
    expect(bar.props?.data.datasets).toHaveLength(1);
    expect(bar.props?.data.datasets[0]).toMatchObject({ label: 'Minutes watched', data: [30, 0, 45] });
    expect(bar.props?.data.datasets[0]?.maxBarThickness).toBeGreaterThan(0);
    expect(bar.props?.options.plugins.legend.display).toBe(false);
    expect(bar.props?.options.scales.x.stacked).toBe(false);
  });

  it('splits the part watched faster than 2x into its own stacked series for the manager', () => {
    mount(DAYS, true);

    expect(bar.props?.data.datasets.map((set) => [set.label, set.data, set.stack])).toEqual([
      ['Normal speed', [20, 0, 45], 'minutes'],
      ['Faster than 2x', [10, 0, 0], 'minutes'],
    ]);
    expect(bar.props?.options.plugins.legend.display).toBe(true);
    expect(bar.props?.options.scales.y.stacked).toBe(true);
  });

  it('never draws a negative bar when the fast minutes exceed the day total', () => {
    mount([dailyPoint('2026-12-22', 5, { fast_minutes: 9 })] as unknown as LearningDailyPoint[], true);

    expect(bar.props?.data.datasets[0]?.data).toEqual([0]);
  });

  it('words a tooltip with the series name and the minutes, and copes with a missing value or name', () => {
    mount(DAYS);
    const label = bar.props?.options.plugins.tooltip.callbacks.label;

    expect(label?.({ dataset: { label: 'Minutes watched' }, parsed: { y: 75 } })).toBe('Minutes watched: 75 min');
    expect(label?.({ dataset: {}, parsed: { y: null } })).toBe(': 0 min');
  });

  it('offers the same days as a list, and hides it again', async () => {
    mount(DAYS);
    const toggle = screen.getByRole('button', { name: 'Show the days as a list' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);
    const list = screen.getByRole('list', { name: 'Minutes per day' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).getAllByText('30 min watched, 1 completed')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Hide the list' }));
    await waitFor(() => expect(screen.queryByTestId('daily-chart-list')).toBeNull());
  });
});
