import { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { buttonSpec } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { renderWithProviders } from '@/utils/test-utils';

describe('DuncitButton with a long label', () => {
  it('has a floor rather than a fixed height, and lets the label wrap', () => {
    const label = 'Continue to payment and confirm your booking';
    renderWithProviders(<DuncitButton label={label} onPress={jest.fn()} testID="long" />);

    const drawn = StyleSheet.flatten(screen.getByTestId('long').props.style);
    const spec = buttonSpec({
      variant: 'solid',
      tone: 'primary',
      size: 'md',
      disabled: false,
      loading: false,
      fullWidth: false,
    });
    expect(drawn.minHeight).toBe(spec.height);
    expect(drawn.height).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByText(label).props.style).flexShrink).toBe(1);
  });
});
