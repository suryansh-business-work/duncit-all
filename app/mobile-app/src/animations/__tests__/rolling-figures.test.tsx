import { screen } from '@testing-library/react-native';

import { BarLabel } from '@/components/details/BarLabel';
import { StatTile } from '@/components/studio/StatTile';
import { renderWithProviders } from '@/utils/test-utils';

describe('StatTile', () => {
  it('rolls a figure that fits', () => {
    renderWithProviders(<StatTile label="Earned" value="₹900.00" />);
    expect(screen.getByTestId('stat-tile-value')).toHaveTextContent('₹900.00');
    expect(screen.getByTestId('rolling-digits', { includeHiddenElements: true })).toBeTruthy();
  });

  it('still rolls a figure of exactly twelve characters', () => {
    renderWithProviders(<StatTile label="Earned" value="₹12345678.00" />);
    expect(screen.getByTestId('rolling-digits', { includeHiddenElements: true })).toBeTruthy();
  });

  it('keeps the shrink-to-fit text for a longer one', () => {
    renderWithProviders(<StatTile label="Earned" value="₹123456789.00" />);
    expect(screen.getByTestId('stat-tile-value').props.adjustsFontSizeToFit).toBe(true);
    expect(screen.queryByTestId('rolling-digits', { includeHiddenElements: true })).toBeNull();
  });
});

describe('BarLabel rolling price', () => {
  it('rolls the figure and keeps the venue part on its own line', () => {
    renderWithProviders(
      <BarLabel value="₹499" detail=" + ₹100" emphasis="price" rolls valueTestID="bar-price" />,
    );
    expect(screen.getByTestId('bar-price')).toHaveTextContent('₹499');
    expect(screen.getByText('+ ₹100')).toBeOnTheScreen();
  });

  it('shows the figure alone when there is no venue part', () => {
    renderWithProviders(<BarLabel value="₹499" emphasis="price" rolls valueTestID="bar-price" />);
    expect(screen.getByTestId('bar-price')).toHaveTextContent('₹499');
    expect(screen.queryByText(/\+/)).toBeNull();
  });
});
