import type { ReactElement } from 'react';
import { screen } from '@testing-library/react-native';

import { InsightsBars, InsightsLine } from '@/components/host-manage/host-insights/InsightCharts';
import { InsightsDonut } from '@/components/host-manage/host-insights/InsightsDonut';
import { renderWithProviders } from '@/utils/test-utils';

// gifted-charts draws SVG; record the props each chart receives instead, so the
// tests check what we hand the library (labels, axis, centre) rather than SVG.
interface ChartItem {
  value: number;
  label?: string;
  color?: string;
  frontColor?: string;
  dataPointText?: string;
  topLabelComponent?: () => ReactElement | null;
}
interface ChartProps {
  data: ChartItem[];
  hideDataPoints?: boolean;
  areaChart?: boolean;
  maxValue?: number;
  stepValue?: number;
  noOfSections?: number;
  formatYLabel?: (label: string) => string;
  innerCircleColor?: string;
  centerLabelComponent?: () => ReactElement;
}
const mockProps: Record<string, ChartProps> = {};
const chart = (name: string): ChartProps => {
  const props = mockProps[name];
  if (!props) throw new Error(`${name} chart was not rendered`);
  return props;
};
jest.mock('react-native-gifted-charts', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  const stub = (name: string) =>
    function ChartStub(props: ChartProps) {
      mockProps[name] = props;
      return <View testID={`chart-${name}`} />;
    };
  return { BarChart: stub('bar'), LineChart: stub('line'), PieChart: stub('pie') };
});

const months = [
  { label: 'Jun', value: 0 },
  { label: 'Jul', value: 3 },
  { label: 'Aug', value: 1 },
];

describe('InsightsLine', () => {
  it('prints each value over its point and keeps the axis on whole numbers', () => {
    renderWithProviders(<InsightsLine data={months} color="#123456" area />);
    const props = chart('line');
    expect(props.data.map((d) => d.dataPointText)).toEqual(['0', '3', '1']);
    expect(props.data.map((d) => d.label)).toEqual(['Jun', 'Jul', 'Aug']);
    expect(props.hideDataPoints).toBe(false);
    expect([props.maxValue, props.stepValue, props.noOfSections]).toEqual([4, 1, 4]);
    expect(props.formatYLabel?.('4.0')).toBe('4');
    expect(props.formatYLabel?.('2.5000001')).toBe('3');
    expect(props.areaChart).toBe(true);
  });

  it('drops the value labels once there are too many points to read', () => {
    const many = Array.from({ length: 13 }, (_, i) => ({ label: `P${i}`, value: i }));
    renderWithProviders(<InsightsLine data={many} color="#123456" area={false} />);
    const props = chart('line');
    expect(props.data.every((d) => d.dataPointText === undefined)).toBe(true);
    expect(props.hideDataPoints).toBe(true);
    expect([props.maxValue, props.stepValue]).toEqual([12, 3]);
  });
});

describe('InsightsBars', () => {
  it('labels non-zero bars with a compact amount and formats the axis the same way', () => {
    renderWithProviders(
      <InsightsBars
        data={[
          { label: 'Jul', value: 12500 },
          { label: 'Aug', value: 0 },
        ]}
        color="#123456"
      />,
    );
    const props = chart('bar');
    const [full, empty] = props.data;
    const emptyLabel = empty?.topLabelComponent?.();
    if (!emptyLabel) throw new Error('every bar is handed a label function');
    renderWithProviders(emptyLabel);
    expect(screen.queryByText('0')).toBeNull();
    const label = full?.topLabelComponent?.();
    if (!label) throw new Error('a bar with money must carry a label');
    renderWithProviders(label);
    expect(screen.getByText('12.5k')).toBeOnTheScreen();
    expect(props.formatYLabel?.('3000')).toBe('3k');
    expect(full?.frontColor).toBe('#123456');
  });
});

describe('InsightsDonut', () => {
  const slices = [
    { label: 'Upcoming', value: 1, color: '#f59e0b' },
    { label: 'Ongoing', value: 1, color: '#22c55e' },
    { label: 'Completed', value: 1, color: '#3b82f6' },
    { label: 'Cancelled', value: 0, color: '#ef4444' },
  ];

  it('lists each state with its count and a share that adds up to 100%', () => {
    renderWithProviders(<InsightsDonut slices={slices} />);
    expect(screen.getAllByTestId('insights-legend-row')).toHaveLength(4);
    expect(screen.getByText('1 · 34%')).toBeOnTheScreen();
    expect(screen.getAllByText('1 · 33%')).toHaveLength(2);
    expect(screen.getByText('0 · 0%')).toBeOnTheScreen();
  });

  it('fills the hole with the card surface and puts the total in it', () => {
    renderWithProviders(<InsightsDonut slices={slices} />);
    const props = chart('pie');
    expect(props.innerCircleColor).toBeTruthy();
    expect(props.innerCircleColor).not.toBe('white');
    expect(props.data.map((d) => d.color)).toEqual(slices.map((s) => s.color));
    const centre = props.centerLabelComponent?.();
    if (!centre) throw new Error('the donut must draw a centre label');
    renderWithProviders(centre);
    expect(screen.getByTestId('insights-donut-total')).toHaveTextContent('3');
    expect(screen.getByText('Total pods')).toBeOnTheScreen();
  });
});
