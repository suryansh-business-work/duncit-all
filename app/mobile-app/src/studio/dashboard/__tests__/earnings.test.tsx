import { fireEvent, renderHook, screen } from '@testing-library/react-native';

import { useDateFormat } from '@/hooks/useDateFormat';
import { renderWithProviders } from '@/utils/test-utils';

import { EarningsCard, type EarningsState } from '../earnings/EarningsCard';
import { TrendBars } from '../earnings/TrendBars';
import type {
  StudioEarningBar as EarningBar,
  StudioEarnings,
  StudioTrendBar as TrendBar,
} from '@duncit/utils';
import type { DashboardWindow } from '@/components/dashboard-period/dashboardPeriod';

const WINDOW: DashboardWindow = {
  from: '2026-08-31T18:30:00.000Z',
  to: '2026-11-30T18:29:59.999Z',
  days: { from: '2026-09-01', to: '2026-11-30' },
};
const MONTHS: EarningBar[] = [
  { start: '2026-09-01', unit: 'MONTH', earning: 2000, pods: 2, orders: 0 },
  { start: '2026-10-01', unit: 'MONTH', earning: 0, pods: 0, orders: 0 },
  { start: '2026-11-01', unit: 'MONTH', earning: 50, pods: 1, orders: 0 },
];
const VALUES: TrendBar[] = MONTHS.map(({ start, unit, earning }) => ({
  start,
  unit,
  value: earning,
}));
const rupees = (value: number) => `₹${value}`;
const EARNED: StudioEarnings = { currency: '₹', total: 2050, bars: MONTHS, pods: 3 };

const state = (over: Partial<EarningsState> = {}): EarningsState => ({
  earnings: EARNED,
  failed: false,
  retry: jest.fn(),
  ...over,
});

const renderCard = (studio: 'venue' | 'host' | 'club' | 'brand', earningsState = state()) =>
  renderWithProviders(
    <EarningsCard
      studio={studio}
      choice={{ preset: 'LAST_3_MONTHS', from: '', to: '' }}
      window={WINDOW}
      onPeriodChange={jest.fn()}
      state={earningsState}
    />,
  );

describe('TrendBars', () => {
  it('draws a bar per month, tallest for the best one, and names the series for a screen reader', () => {
    const fmt = renderHook(() => useDateFormat()).result.current;
    renderWithProviders(<TrendBars testID="earnings" bars={VALUES} format={rupees} />);
    const sep = fmt.formatPattern('2026-09-01', 'MMM');
    expect(screen.getByTestId('earnings-bars').props['aria-label']).toBe(
      `${sep} ₹2000, ${fmt.formatPattern('2026-10-01', 'MMM')} ₹0, ${fmt.formatPattern('2026-11-01', 'MMM')} ₹50`,
    );
    expect(screen.getByTestId('earnings-bar-2026-09-01')).toHaveStyle({ height: '100%' });
    // A month with nothing earned draws a thin line under its zero; a small one still shows a sliver.
    expect(screen.getByTestId('earnings-bar-2026-10-01')).toHaveStyle({ height: 0, minHeight: 4 });
    expect(screen.getByText('₹0')).toBeTruthy();
    expect(screen.getByTestId('earnings-bar-2026-11-01')).toHaveStyle({ height: '4%' });
    expect(screen.getByText('₹2000')).toBeTruthy();
    expect(screen.getByText(sep)).toBeTruthy();
  });

  it('names a week by the day it starts', () => {
    const fmt = renderHook(() => useDateFormat()).result.current;
    const weeks: TrendBar[] = [
      { start: '2026-11-02', unit: 'WEEK', value: 300 },
      { start: '2026-11-09', unit: 'WEEK', value: 600 },
    ];
    renderWithProviders(<TrendBars testID="earnings" bars={weeks} format={rupees} />);
    expect(screen.getByText(fmt.formatPattern('2026-11-02', 'd MMM'))).toBeTruthy();
    expect(screen.getByTestId('earnings-bar-2026-11-02')).toHaveStyle({ height: '50%' });
  });

  it('draws only thin lines with their zero when the figure is nothing', () => {
    renderWithProviders(
      <TrendBars
        testID="earnings"
        bars={[{ start: '2026-11-02', unit: 'WEEK', value: 0 }]}
        format={rupees}
      />,
    );
    expect(screen.getByTestId('earnings-bar-2026-11-02')).toHaveStyle({ height: 0, minHeight: 4 });
    expect(screen.getByText('₹0')).toBeTruthy();
  });
});

describe('EarningsCard', () => {
  it('shows the period’s total, its chart and what the figure counts', () => {
    renderCard('host');
    expect(screen.getByText('Earnings')).toBeTruthy();
    expect(screen.getByTestId('earnings-total')).toHaveTextContent('₹2,050');
    // Each bar's money, short and in the platform currency.
    expect(screen.getByTestId('earnings-bars').props['aria-label']).toMatch(/₹2k, .* ₹0, .* ₹50$/);
    expect(screen.getByTestId('earnings-caption')).toHaveTextContent(
      'What you earned from pods you hosted in these dates.',
    );
    expect(screen.getByTestId('dashboard-period')).toBeTruthy();
  });

  it.each([
    [
      'venue',
      'Your share of pods held at this venue in these dates.',
      'in this period, at this venue',
    ],
    ['club', 'Your club admin share of pods held in these dates.', 'club admin payouts'],
    [
      'brand',
      'Sales after Duncit’s commission, from orders in these dates.',
      'Cancelled, failed and returned',
    ],
  ] as const)(
    '%s: says what its own figure counts, at length behind the info button',
    (studio, caption, info) => {
      renderCard(studio);
      expect(screen.getByTestId('earnings-caption')).toHaveTextContent(caption);
      fireEvent.press(screen.getByTestId('earnings-info'));
      expect(screen.getByText(new RegExp(info))).toBeTruthy();
    },
  );

  it('says so instead of drawing an empty chart when nothing was earned', () => {
    renderCard('host', state({ earnings: { ...EARNED, total: 0, bars: [] } }));
    expect(screen.getByTestId('earnings-total')).toHaveTextContent('₹0');
    expect(screen.getByTestId('earnings-empty')).toHaveTextContent(
      'No earnings in these dates yet.',
    );
    expect(screen.queryByTestId('earnings-bars')).toBeNull();
  });

  it('says it is loading until the figure arrives', () => {
    renderCard('host', state({ earnings: null }));
    expect(screen.getByTestId('earnings-loading')).toHaveTextContent('Loading your earnings');
    expect(screen.queryByTestId('earnings-total')).toBeNull();
  });

  it('offers to try again when the figure could not load', () => {
    const retry = jest.fn();
    renderCard('host', state({ earnings: null, failed: true, retry }));
    expect(screen.getByTestId('earnings-failed')).toHaveTextContent(
      /We couldn’t load your earnings\./,
    );
    fireEvent.press(screen.getByTestId('earnings-retry'));
    expect(retry).toHaveBeenCalled();
  });
});
