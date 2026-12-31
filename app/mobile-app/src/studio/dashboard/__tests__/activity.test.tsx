import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';

import { ActivityCard } from '../earnings/ActivityCard';
import type { StudioEarningBar as EarningBar, StudioEarnings } from '@duncit/utils';

const BARS: EarningBar[] = [
  { start: '2026-09-01', unit: 'MONTH', earning: 2000, pods: 4, orders: 0 },
  { start: '2026-10-01', unit: 'MONTH', earning: 0, pods: 0, orders: 3 },
  { start: '2026-11-01', unit: 'MONTH', earning: 50, pods: 2, orders: 1200 },
];
const earned = (bars: EarningBar[] = BARS): StudioEarnings => ({
  currency: '₹',
  total: 2050,
  bars,
});

describe('ActivityCard', () => {
  it('draws events conducted per bar for a venue, with what it counts under it and behind the info button', () => {
    renderWithProviders(<ActivityCard studio="venue" earnings={earned()} />);
    expect(screen.getByText('Events conducted')).toBeTruthy();
    expect(screen.getByTestId('activity-bar-2026-09-01')).toHaveStyle({ height: '100%' });
    expect(screen.getByTestId('activity-bar-2026-10-01')).toHaveStyle({ height: 0 });
    expect(screen.getByTestId('activity-bar-2026-11-01')).toHaveStyle({ height: '50%' });
    expect(screen.getByTestId('activity-caption')).toHaveTextContent(
      'Events completed at this venue in each week or month of these dates.',
    );
    fireEvent.press(screen.getByTestId('activity-info'));
    expect(screen.getByText(/Cancelled and test events are left out/)).toBeTruthy();
  });

  it.each([
    ['host', 'Pods hosted', 'Pods you hosted in each week'],
    ['club', 'Club pods', 'approved club admin payout'],
  ] as const)('%s: counts pods under its own title', (studio, title, caption) => {
    renderWithProviders(<ActivityCard studio={studio} earnings={earned()} />);
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByTestId('activity-caption')).toHaveTextContent(new RegExp(caption));
    expect(screen.getByTestId('activity-bars').props['aria-label']).toMatch(/ 4, .* 0, .* 2$/);
  });

  it('draws orders for a brand, short when there are many', () => {
    renderWithProviders(<ActivityCard studio="brand" earnings={earned()} />);
    expect(screen.getByText('Orders')).toBeTruthy();
    expect(screen.getByTestId('activity-bar-2026-11-01')).toHaveStyle({ height: '100%' });
    expect(screen.getByTestId('activity-bar-2026-09-01')).toHaveStyle({ height: 0 });
    expect(screen.getByText('1.2k')).toBeTruthy();
    fireEvent.press(screen.getByTestId('activity-info'));
    expect(screen.getByText(/each order once/)).toBeTruthy();
  });

  it.each([
    ['venue', 'No completed events in these dates yet.'],
    ['host', 'No pods in these dates yet.'],
    ['brand', 'No orders in these dates yet.'],
  ] as const)('%s: says so instead of drawing an empty chart', (studio, empty) => {
    const quiet = BARS.map((bar) => ({ ...bar, pods: 0, orders: 0 }));
    renderWithProviders(<ActivityCard studio={studio} earnings={earned(quiet)} />);
    expect(screen.getByTestId('activity-empty')).toHaveTextContent(empty);
    expect(screen.queryByTestId('activity-bars')).toBeNull();
  });

  it('shows nothing while the earnings load or after they failed', () => {
    renderWithProviders(<ActivityCard studio="venue" earnings={null} />);
    expect(screen.queryByTestId('studio-activity')).toBeNull();
  });
});
