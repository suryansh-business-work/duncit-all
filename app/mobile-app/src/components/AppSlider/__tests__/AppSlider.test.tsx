import { screen } from '@testing-library/react-native';

import { AppSlider } from '@/components/AppSlider';
import { renderWithProviders } from '@/utils/test-utils';

describe('AppSlider', () => {
  it('is a plain slider unless it is told what has loaded', () => {
    renderWithProviders(<AppSlider testID="plain" min={0} max={10} value={[3]} />);
    expect(screen.getByTestId('plain')).toBeOnTheScreen();
    expect(screen.queryByTestId('app-slider-buffered')).toBeNull();
  });

  it('draws the loaded part of a media seek bar on its rail', () => {
    renderWithProviders(<AppSlider testID="seek" min={0} max={10} value={[3]} buffered={0.25} />);
    expect(screen.getByTestId('app-slider-buffered')).toHaveStyle({ width: '25%' });
  });
});
