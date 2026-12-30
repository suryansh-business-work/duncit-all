import { screen } from '@testing-library/react-native';
import { radii } from '@duncit/auth-tokens';
import { BUTTON_SIZES } from '@duncit/buttons-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { renderWithProviders } from '@/utils/test-utils';

const corner = () => screen.getByTestId('primary-button');

describe('PrimaryButton corner', () => {
  it('is the pill of its size unless a screen asks for another', () => {
    renderWithProviders(<PrimaryButton label="Continue" onPress={jest.fn()} />);
    expect(corner()).toHaveStyle({ borderTopLeftRadius: BUTTON_SIZES.lg.borderRadius });
  });

  it('takes the field card’s corner on the sign-in screens', () => {
    renderWithProviders(<PrimaryButton label="Continue" onPress={jest.fn()} radius={radii.lg} />);
    expect(corner()).toHaveStyle({ borderTopLeftRadius: radii.lg });
  });
});
