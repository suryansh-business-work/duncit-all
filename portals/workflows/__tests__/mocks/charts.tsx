/**
 * A stand-in for `react-chartjs-2`. jsdom has no canvas context, so Chart.js can
 * never draw — and it is Chart.js, not the console, that would call the tick
 * and tooltip callbacks. The stand-in records the `data` and `options` each
 * chart was given (by its accessible label), so a suite can read the datasets
 * and call those callbacks as Chart.js would.
 *
 * Mount it with: vi.mock('react-chartjs-2', () => import('../../mocks/charts'))
 */

export interface RecordedChart {
  type: 'line' | 'bar' | 'doughnut';
  data: {
    labels?: unknown[];
    datasets: Array<Record<string, unknown> & { label?: string; data: unknown[] }>;
  };
  options: Record<string, unknown>;
  label: string;
}

export const charts: RecordedChart[] = [];

export function resetCharts(): void {
  charts.length = 0;
}

/** The last chart drawn whose accessible label contains `text`. */
export const chartLabelled = (text: string): RecordedChart | undefined =>
  [...charts].reverse().find((chart) => chart.label.includes(text));

interface ChartProps {
  data: RecordedChart['data'];
  options: RecordedChart['options'];
  'aria-label': string;
}

const draw = (type: RecordedChart['type'], props: Readonly<ChartProps>) => {
  charts.push({ type, data: props.data, options: props.options, label: props['aria-label'] });
  return <canvas role="img" aria-label={props['aria-label']} data-testid={`${type}-chart`} />;
};

export function Line(props: Readonly<ChartProps>) {
  return draw('line', props);
}

export function Bar(props: Readonly<ChartProps>) {
  return draw('bar', props);
}

export function Doughnut(props: Readonly<ChartProps>) {
  return draw('doughnut', props);
}

/** Walks a dotted path through the recorded options, e.g. `scales.y.ticks.callback`. */
export function optionAt(chart: RecordedChart | undefined, dotted: string): unknown {
  let cursor: unknown = chart?.options;
  for (const key of dotted.split('.')) {
    cursor = (cursor as Record<string, unknown> | undefined)?.[key];
  }
  return cursor;
}
