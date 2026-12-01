import { fireEvent, screen } from '@testing-library/react-native';
import type { EarningsBucket, EarningsSplit } from '@duncit/utils';

import { EarningsSplitAccordion } from '@/components/create-pod/price-panel/EarningsSplitAccordion';
import { renderWithProviders } from '@/utils/test-utils';

const bucket = (over: Partial<EarningsBucket> & Pick<EarningsBucket, 'key' | 'title'>) =>
  ({ amount: 100, share_pct: 10, lines: [], ...over }) as EarningsBucket;

const renderSplit = (buckets: EarningsBucket[], venueShortfall = false) =>
  renderWithProviders(
    <EarningsSplitAccordion
      split={{ buckets, reconciled: true } as EarningsSplit}
      money={(value) => `₹${value.toFixed(2)}`}
      venueShortfall={venueShortfall}
    />,
  );

describe('EarningsSplitAccordion', () => {
  it('shows the heading and no row when the split has nothing in it', () => {
    renderSplit([]);
    expect(screen.getByText('Where the rest goes')).toBeOnTheScreen();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByTestId('price-panel-reconcile-warning')).toBeNull();
  });

  it('prints a row’s note only once that row is open', () => {
    renderSplit([
      bucket({ key: 'host', title: 'Your Earning (Host)' }),
      bucket({ key: 'govt', title: 'Govt Charges (GST)', note: 'Goes to the government.' }),
    ]);
    expect(screen.queryByTestId('price-panel-split-note-govt')).toBeNull();

    fireEvent.press(screen.getByTestId('price-panel-split-govt'));
    expect(screen.getByTestId('price-panel-split-note-govt')).toHaveTextContent(
      'Goes to the government.',
    );
    expect(screen.queryByTestId('price-panel-split-note-host')).toBeNull();
  });

  it('flags a venue shortfall on the venue row alone', () => {
    renderSplit(
      [
        bucket({ key: 'host', title: 'Your Earning (Host)' }),
        bucket({ key: 'venue', title: 'Venue Take' }),
        bucket({ key: 'govt', title: 'Govt Charges (GST)' }),
      ],
      true,
    );
    expect(screen.getByTestId('price-panel-venue-group-invalid')).toBeOnTheScreen();
    expect(screen.queryByTestId('price-panel-host-group-invalid')).toBeNull();
    expect(screen.queryByTestId('price-panel-govt-group-invalid')).toBeNull();
  });
});
