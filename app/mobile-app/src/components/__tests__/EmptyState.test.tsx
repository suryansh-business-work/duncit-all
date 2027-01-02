import { fireEvent, screen } from '@testing-library/react-native';

import { EmptyState } from '@/components/EmptyState';
import { renderWithProviders } from '@/utils/test-utils';

describe('EmptyState', () => {
  it('draws the state on a surface card with a small icon disc and runs the action', () => {
    const onAction = jest.fn();
    renderWithProviders(
      <EmptyState
        testID="cart-empty"
        icon="shopping-cart"
        title="Your cart is empty"
        hint="Add products from any Pod Shop."
        actionLabel="Explore Pod Shop"
        actionTestID="cart-empty-cta"
        onAction={onAction}
      />,
    );
    expect(screen.getByTestId('cart-empty')).toHaveStyle({ borderTopLeftRadius: 24 });
    expect(screen.getByTestId('cart-empty-hint')).toHaveTextContent(
      'Add products from any Pod Shop.',
    );
    fireEvent.press(screen.getByTestId('cart-empty-cta'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('is just the icon and the line when there is no hint or action', () => {
    renderWithProviders(<EmptyState testID="empty" icon="inbox" title="Nothing yet" />);
    expect(screen.getByTestId('empty-title')).toHaveTextContent('Nothing yet');
    expect(screen.queryByTestId('empty-hint')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
