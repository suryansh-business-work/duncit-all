import { fireEvent, screen } from '@testing-library/react-native';

import { ActionRow } from '@/components/host-manage/ActionRow';
import { renderWithProviders } from '@/utils/test-utils';

describe('ActionRow', () => {
  it('shows a second line under a dangerous action and still presses', () => {
    const onPress = jest.fn();
    renderWithProviders(
      <ActionRow
        testID="row"
        icon="delete"
        label="Delete drafts"
        detail="3 drafts"
        tint="#000000"
        danger
        onPress={onPress}
      />,
    );

    expect(screen.getByTestId('row')).toHaveTextContent(/Delete drafts/);
    expect(screen.getByTestId('row')).toHaveTextContent(/3 drafts/);
    fireEvent.press(screen.getByTestId('row'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is announced as shut while it cannot be used', () => {
    renderWithProviders(
      <ActionRow
        testID="row"
        icon="lock"
        label="Payouts"
        tint="#000000"
        disabled
        onPress={jest.fn()}
      />,
    );

    expect(screen.getByTestId('row')).toBeDisabled();
    expect(screen.getByTestId('row')).not.toHaveTextContent(/drafts/);
  });
});
