/**
 * The daily line chart: a quiet period says so instead of drawing flat lines;
 * otherwise each series is drawn in its theme colour, the legend shows only
 * when there is more than one line, and the chart is named with each total.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';

const seen = vi.hoisted(() => ({ props: null as null | { data: unknown; options: unknown } }));

vi.mock('react-chartjs-2', () => ({
  Line: (props: { data: unknown; options: unknown }) => {
    seen.props = props;
    return <canvas />;
  },
}));

import DailyLineChart from './DailyLineChart';

const theme = createTheme({ palette: { primary: { main: '#5b3df5' }, secondary: { main: '#00a389' } } });
const dates = ['2026-12-01', '2026-12-02'];

const renderChart = (series: Parameters<typeof DailyLineChart>[0]['series'], testId?: string) =>
  render(
    <ThemeProvider theme={theme}>
      <DailyLineChart dates={dates} series={series} title="Answers per day" emptyText="No answers in this period." testId={testId} />
    </ThemeProvider>,
  );

describe('DailyLineChart', () => {
  it('says the period is empty instead of drawing zeros', () => {
    seen.props = null;
    renderChart([{ label: 'External', data: [0, 0], tone: 'primary' }], 'daily');
    expect(screen.getByTestId('daily-empty')).toHaveTextContent('No answers in this period.');
    expect(seen.props).toBeNull();
  });

  it('says so without a test id too', () => {
    renderChart([{ label: 'External', data: [0, 0], tone: 'primary' }]);
    expect(screen.getByText('No answers in this period.')).not.toHaveAttribute('data-testid');
  });

  it('draws one line in the primary colour with no legend', () => {
    renderChart([{ label: 'Completed', data: [2, 5], tone: 'primary' }], 'daily');
    expect(screen.getByRole('img', { name: 'Answers per day: Completed 7' })).toHaveAttribute('data-testid', 'daily');
    const { data, options } = seen.props as { data: { labels: string[]; datasets: { borderColor: string; data: number[] }[] }; options: { plugins: { legend: { display: boolean } } } };
    expect(data.labels).toHaveLength(2);
    expect(data.datasets).toEqual([expect.objectContaining({ label: 'Completed', data: [2, 5], borderColor: '#5b3df5' })]);
    expect(options.plugins.legend.display).toBe(false);
  });

  it('draws two lines in their own colours with a legend', () => {
    renderChart([
      { label: 'External', data: [4, 6], tone: 'primary' },
      { label: 'Internal', data: [1, 0], tone: 'secondary' },
    ]);
    expect(screen.getByRole('img', { name: 'Answers per day: External 10, Internal 1' })).toBeInTheDocument();
    const { data, options } = seen.props as { data: { datasets: { borderColor: string }[] }; options: { plugins: { legend: { display: boolean } } } };
    expect(data.datasets.map((set) => set.borderColor)).toEqual(['#5b3df5', '#00a389']);
    expect(options.plugins.legend.display).toBe(true);
  });
});
